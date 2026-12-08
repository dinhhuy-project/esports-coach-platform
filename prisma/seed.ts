import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { testDatabaseUrl } from "../tests/database";
import { seedDemo } from "./demo";
import { seedAnalyticsDemo } from "./analytics-demo";
import { seedScoutingDemo } from "./scouting-demo";
import { seedLineupDemo } from "./lineup-demo";

async function main() {
  const connectionString = process.argv.includes("--test-db") ? testDatabaseUrl() : process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Thiếu cấu hình DB.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const { coachId, teamId } = await seedDemo(db, process.env.DEMO_EMAIL, process.env.DEMO_PASSWORD);
    if (process.argv.includes("--analytics")) await seedAnalyticsDemo(db,coachId);
    if (process.argv.includes("--lineups")) await seedLineupDemo(db,coachId,teamId);
    if (process.argv.includes("--scouting")) await seedScoutingDemo(db,coachId);
    console.info("Tài khoản và đội nhà DEMO đã sẵn sàng.");
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error("Seed DEMO thất bại. Kiểm tra DB, migration và thông tin DEMO_EMAIL / DEMO_PASSWORD.");
  process.exitCode = 1;
});
