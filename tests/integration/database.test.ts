import "dotenv/config";
import { randomInt } from "node:crypto";
import { insertDemoChampions } from "../../prisma/fixtures/champions";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, expect, it, vi } from "vitest";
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

it("seeds a cold catalog during a concurrent insert without overwriting Riot metadata", async () => {
  const id = randomInt(1_000_000_000, 2_000_000_000);
  const riot = { id, name: "Tên từ Riot", slug: "RiotFixture" + id, catalogVersion: "16.23.1" };
  const picks = [[id, "Demo"], [id + 1, "DemoSpare" + id]] as const;
  let competing: Promise<PromiseSettledResult<void>[]> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.champion.create({ data: riot });
      competing = Promise.allSettled([db.$transaction((other) => insertDemoChampions(other, picks))]);
      // Commit only once PostgreSQL confirms that the other writer is waiting on this transaction.
      await vi.waitFor(async () => {
        const [row] = await tx.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS (SELECT FROM pg_locks l WHERE NOT l.granted AND pg_backend_pid() = ANY(pg_blocking_pids(l.pid))) AS waiting`;
        expect(row.waiting).toBe(true);
      }, { timeout: 5000 });
    }, { timeout: 10000 });
    const [result] = (await competing)!;
    if (result.status === "rejected") throw result.reason;
    await db.$transaction((tx) => insertDemoChampions(tx, picks));
    expect(await db.champion.findMany({ where: { id: { in: [id, id + 1] } }, orderBy: { id: "asc" } })).toEqual([
      riot, { id: id + 1, name: picks[1][1], slug: picks[1][1], catalogVersion: "DEMO" },
    ]);
  } finally {
    await competing;
    await db.champion.deleteMany({ where: { OR: [{ id, slug: riot.slug }, { id: id + 1, slug: picks[1][1] }] } });
  }
}, 15000);
