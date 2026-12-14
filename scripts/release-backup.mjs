import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { pipeline } from "node:stream/promises";

const compose = ["compose", "--env-file", ".env.release", "-f", "compose.release.yaml"];
function command(args, input = null, output = null) {
  return new Promise((resolveCommand, reject) => {
    const child = spawn("docker", [...compose, ...args], { shell:false, stdio:["pipe","pipe","pipe"] });
    const chunks = [], streams = [];
    child.on("error", reject);
    child.stderr.resume();
    if (input) streams.push(pipeline(input, child.stdin)); else child.stdin.end();
    if (output) streams.push(pipeline(child.stdout, output));
    else child.stdout.on("data", (chunk) => chunks.push(chunk));
    for (const stream of streams) stream.catch(reject);
    child.on("close", async (code) => {
      try { await Promise.all(streams); if (code !== 0) throw new Error("Docker backup/restore operation failed."); resolveCommand(Buffer.concat(chunks).toString("utf8").trim()); }
      catch (error) { reject(error); }
    });
  });
}
const [mode, argument] = process.argv.slice(2);
try {
  if (!["backup","rehearse"].includes(mode) || !argument) throw new Error("Usage: node scripts/release-backup.mjs backup|rehearse <archive.dump>");
  const archive = resolve(argument);
  if (mode === "backup") {
    await mkdir(dirname(archive), {recursive:true});
    await command(["exec","-T","db","pg_dump","-U","coach_release","-d","esports_release","-Fc","--no-owner","--no-acl"], null,
      createWriteStream(archive, {flags:"wx",mode:0o600}));
    if ((await stat(archive)).size === 0) throw new Error("Empty archive.");
    console.info("Backup saved; archive contains private application data. Keep it outside source control.");
  } else {
    await stat(archive);
    await command(["--profile","recovery","up","-d","--wait","restore-db"]);
    const count = await command(["exec","-T","restore-db","psql","-U","coach_release","-d","esports_restore","-Atc",
      "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'"]);
    if (count !== "0") throw new Error("Restore destination is not empty; refusing to overwrite it. Source DB was not changed.");
    await command(["exec","-T","restore-db","pg_restore","-U","coach_release","-d","esports_restore","--no-owner","--no-acl","--exit-on-error","--single-transaction"], createReadStream(archive));
    console.info("Restored into disposable esports_restore only. Compare snapshots before considering recovery.");
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
