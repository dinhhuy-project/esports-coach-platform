import { getDb } from "../src/lib/db";
import { seedReleaseDemo } from "../prisma/release-demo";

const db = getDb();
seedReleaseDemo(db, process.env.DEMO_EMAIL, process.env.DEMO_PASSWORD)
  .then((report) => console.info(JSON.stringify(report, null, 2)))
  .catch(() => { console.error("Offline DEMO seed failed. Check isolated DB, DEMO credentials and roster prerequisites."); process.exitCode = 1; })
  .finally(() => db.$disconnect());
