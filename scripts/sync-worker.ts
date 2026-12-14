import { writeFile } from "node:fs/promises";
import { getDb } from "../src/lib/db";
import { runNextBatch } from "../src/modules/sync/worker";

const db = getDb();
let stopping = false;
process.on("SIGTERM", () => { stopping = true; });
process.on("SIGINT", () => { stopping = true; });
async function main() {
  console.info(process.env.RIOT_API_KEY ? "Sync worker started." : "Sync worker idle: RIOT_API_KEY is not configured.");
  while (!stopping) {
    try {
      await db.$queryRaw`SELECT 1`;
      const result = process.env.RIOT_API_KEY ? await runNextBatch(db) : null;
      if (result) console.info(JSON.stringify(result));
      await writeFile("/tmp/esports-worker-health", String(Date.now()));
    } catch { console.error("Worker batch unavailable; next poll will retry scheduling."); }
    if (!stopping) await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
main().catch(() => { process.exitCode = 1; }).finally(() => db.$disconnect());
