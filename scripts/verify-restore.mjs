import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const compose = ["compose","--env-file",".env.release","-f","compose.release.yaml"];
function query(service, database, sql) {
  const result = spawnSync("docker",[...compose,"exec","-T",service,"psql","-U","coach_release","-d",database,"-Atc",sql], {encoding:"utf8",maxBuffer:64*1024*1024,shell:false});
  if (result.status !== 0) throw new Error("Restore comparison failed to query database.");
  return result.stdout.trim().split("\n").filter(Boolean);
}
try {
  const tables = query("db","esports_release","SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
  const restored = query("restore-db","esports_restore","SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
  if (JSON.stringify(tables)!==JSON.stringify(restored)) throw new Error("Table lists differ.");
  for (const table of tables) {
    if (!/^[a-z_]+$/.test(table)) throw new Error("Unexpected table name.");
    const sql = `SELECT row_to_json(t)::text FROM public."${table}" t`;
    const digest = (rows) => createHash("sha256").update(rows.sort().join("\n")).digest("hex");
    const a=query("db","esports_release",sql),b=query("restore-db","esports_restore",sql);
    if (digest(a)!==digest(b)) throw new Error("Data differs for "+table);
    console.info(table+": "+a.length+" rows verified");
  }
  console.info("All public tables and saved snapshots match the backup source.");
} catch (error) {console.error(error.message);process.exitCode=1;}
