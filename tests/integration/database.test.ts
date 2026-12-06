import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { testDatabaseUrl } from "../database";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
afterAll(() => db.$disconnect());

it("connects with the dedicated identity on PostgreSQL 16", async () => {
  const [info] = await db.$queryRaw<{ db: string; role: string; major: number }[]>`
    SELECT current_database() AS db, current_user AS role,
           current_setting('server_version_num')::int / 10000 AS major
  `;
  expect(info).toEqual({ db: "esports_coach_test", role: "coach_test", major: 16 });
});

it("finds exactly one completed foundation migration", async () => {
  const migrations = await db.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM "_prisma_migrations"
    WHERE migration_name = '20261206000000_foundation'
      AND finished_at IS NOT NULL AND rolled_back_at IS NULL
  `;
  expect(migrations).toEqual([{ migration_name: "20261206000000_foundation" }]);
});
