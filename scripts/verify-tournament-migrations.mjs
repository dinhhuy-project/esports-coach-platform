import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { parse } from "dotenv";

// Dedicated disposable Compose service only. Never takes DATABASE_URL from the operator.
const env = parse(readFileSync(".env"));
if (!env.TEST_POSTGRES_PASSWORD) throw new Error("TEST_POSTGRES_PASSWORD required.");
const suffix = randomUUID().replaceAll("-", "");
const fresh = "r01_fresh_" + suffix, upgrade = "r01_upgrade_" + suffix;
const compose = ["compose", "--profile", "test", "exec", "-T", "db-test"];
function docker(args, input) {
  const r = spawnSync("docker", [...compose, ...args], { input, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, shell: false });
  if (r.status !== 0) throw new Error("Disposable migration operation failed: " + args[0]);
  return r.stdout.trim();
}
function query(database, sql) {
  if (![fresh, upgrade].includes(database)) throw new Error("Unexpected database target.");
  return docker(["psql", "-X", "-U", "coach_test", "-d", database, "-Atc", sql]);
}
function migrate(database) {
  if (![fresh, upgrade].includes(database)) throw new Error("Unexpected database target.");
  const url = `postgresql://coach_test:${encodeURIComponent(env.TEST_POSTGRES_PASSWORD)}@127.0.0.1:55433/${database}`;
  const r = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, encoding: "utf8", shell: false });
  if (r.status !== 0) throw new Error("Migration deploy failed on disposable DB. Inspect the retained database.");
}
function snapshot(database) {
  const tables = query(database, "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename").split("\n").filter(Boolean);
  return Object.fromEntries(tables.map((table) => {
    if (!/^[a-z_]+$/.test(table)) throw new Error("Unexpected table identifier.");
    const exclusions = table === "teams" ? ["coach_id"] : table === "scouting_reports" ? ["prepared_for_team_id"] : table === "users" ? ["role", "disabled"] : table === "matchup_preparations" ? ["tournament_id", "registration_id", "opponent_registration_id", "tournament_context"] : [];
    const value = exclusions.reduce((sql, field) => sql + ` - '${field}'`, "to_jsonb(t)");
    const filter = table === "_prisma_migrations" ? " WHERE migration_name NOT LIKE '20261213%'" : "";
    const rows = query(database, `SELECT (${value})::text FROM public."${table}" t${filter}`).split("\n").filter(Boolean).sort();
    return [table, { count: rows.length, hash: createHash("sha256").update(rows.join("\n")).digest("hex") }];
  }));
}
try {
  // Archive is the trusted, labeled M11 DEMO snapshot; never restore over an existing database.
  const dump = readFileSync("backups/m11-defense.dump");
  for (const database of [fresh, upgrade]) docker(["createdb", "-U", "coach_test", database]);
  docker(["pg_restore", "-U", "coach_test", "-d", upgrade, "--no-owner", "--no-acl", "--exit-on-error", "--single-transaction"], dump);
  const before = snapshot(upgrade);
  migrate(fresh); migrate(upgrade);
  const after = snapshot(upgrade);
  for (const [table, value] of Object.entries(before)) {
    if (JSON.stringify(value) !== JSON.stringify(after[table])) throw new Error("Existing data changed: " + table);
  }
  for (const database of [fresh, upgrade]) {
    const count = Number(query(database, "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL"));
    if (count !== 16) throw new Error("Unexpected migration count.");
    console.info(database + ": 16 completed migrations");
  }
  if (query(upgrade, "SELECT count(*) FROM matchup_preparations WHERE tournament_id IS NULL") !== String(before.matchup_preparations.count)) throw new Error("Legacy preparation mapping changed.");
  if (query(upgrade, "SELECT count(*) FROM users WHERE role='USER' AND disabled=false") !== String(before.users.count)) throw new Error("Existing users unexpectedly gained privileges.");
  console.info("All " + Object.keys(before).length + " pre-existing tables preserved, including confirmed draft/tactical snapshots. Legacy preparations retained; no automatic Admin promotion.");
  console.info("Disposable databases retained in db-test; no database or volume was reset/deleted.");
} catch (error) { console.error(error.message); process.exitCode = 1; }
