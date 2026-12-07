import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { AnalyticsService } from "@/modules/analytics/service";
import { seedAnalyticsDemo } from "../../prisma/analytics-demo";
import { demoFilter } from "../../prisma/fixtures/player-analytics";
import { SyncService } from "@/modules/sync/service";
import { fixtureSource, sampleMatch } from "../fixtures/riot";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const service = new AnalyticsService(db);
const owners: string[] = [];
async function workspace(isDemo = true) {
  const user = await db.user.create({
    data: { email: crypto.randomUUID() + "@example.test", passwordHash: "disabled", isDemo },
  });
  owners.push(user.id);
  return user.id;
}
afterEach(async () => {
  const where = { ownerId: { in: owners.splice(0) } };
  await db.$transaction([
    db.matchTimeline.deleteMany({ where: { match: where } }),
    db.matchParticipant.deleteMany({ where }),
    db.match.deleteMany({ where }),
    db.syncJob.deleteMany({ where }),
    db.player.deleteMany({ where }),
    db.user.deleteMany({ where: { id: where.ownerId } }),
  ]);
});
const isolatedChampion = 990004;
afterAll(async () => {
  await db.champion.deleteMany({ where: { id: isolatedChampion, slug: "FixtureM04" } });
  await db.$disconnect();
});
it("reads actual M03 sync records, retains partial timeline evidence and excludes an unfinished match", async () => {
  const ownerId = await workspace();
  const player = await db.player.create({
    data: { ownerId, displayName: "FixtureM04", gameName: "One", tagLine: "VN", platform: "VN2" },
  });
  const source = fixtureSource();
  source.catalog = async () => [
    { id: isolatedChampion, slug: "FixtureM04", name: "Fixture M04", version: "1.2.3" },
  ];
  source.match = async (_platform, id) => {
    const match = sampleMatch(id);
    for (const slot of match.info.participants)
      Object.assign(slot, {
        championId: isolatedChampion,
        kills: slot.participantId === 2 ? 3 : 0,
        assists: 3,
        deaths: 0,
        totalDamageDealtToChampions: 15000,
        visionScore: 20,
        wardsPlaced: 12,
        totalMinionsKilled: 120,
        neutralMinionsKilled: 20,
      });
    return match;
  };
  const sync = new SyncService(db, source);
  const job = await sync.create(ownerId, player.id, 2);
  expect((await sync.run(ownerId, job.id)).status).toBe("COMPLETED");
  await db.match.updateMany({ where: { ownerId, externalMatchId: "VN2_70002" }, data: { playedAt: new Date() } });
  await service.refresh(ownerId, player.id, { ...demoFilter, source: "RIOT" });
  const profile = (await service.read(ownerId, player.id, "RIOT", "TOP")).profiles[0];
  expect(profile).toMatchObject({
    sample: 1,
    valid: 1,
    patches: ["16.23"],
    phases: { early: { score: null, games: 0 } },
  });
  expect(profile.history[0]).toMatchObject({ id: "VN2_70001", timeline: true, championName: "Fixture M04" });
  expect(profile.history[0].metrics.find((m) => m.metric === "kda")?.raw).toBe(3);
});
it("upgrades M03 data into persisted Flex profiles, pages evidence and repeats the fixture seed safely", async () => {
  const owner = await workspace(),
    player = await seedAnalyticsDemo(db, owner);
  expect(await seedAnalyticsDemo(db, owner)).toBe(player);
  expect(await db.match.count({ where: { ownerId: owner } })).toBe(12);
  expect((await service.read(owner, player, "DEMO")).profiles).toHaveLength(0);
  await service.refresh(owner, player, demoFilter);
  const { profiles } = await service.read(owner, player, "DEMO");
  expect(profiles.map((p) => p.sample)).toEqual([7, 0, 0, 0, 5]);
  const top = profiles[0],
    support = profiles[4];
  expect(top.version).toBe("player-1.1.0");
  expect(top.performance).not.toBe(support.performance);
  expect(top.history).toHaveLength(5);
  expect(top.pages).toBe(2);
  const page = (await service.read(owner, player, "DEMO", "TOP", 2)).profiles[0];
  expect(page.history).toHaveLength(2);
  expect(page.history[0].id).not.toBe(top.history[0].id);
  const missing = support.history.find((g) => !g.timeline)!;
  expect(missing.score).toBeNull();
  expect(missing.phases.early).toBeNull();
  const computed = await db.playerRoleProfile.findMany({ where: { ownerId: owner } });
  expect(new Set(computed.map((x) => x.computedAt.toISOString()))).toEqual(new Set([top.asOf]));
  await service.refresh(owner, player, { ...demoFilter, source: "RIOT" });
  expect((await service.read(owner, player, "RIOT", "TOP")).profiles[0].sample).toBe(0);
  expect((await service.read(owner, player, "DEMO", "TOP")).profiles[0].sample).toBe(7);
});
it("restricts evidence and overrides to the owner, preserves the coach decision on refresh", async () => {
  const owner = await workspace(),
    other = await workspace(false),
    player = await seedAnalyticsDemo(db, owner);
  await expect(seedAnalyticsDemo(db, other)).rejects.toThrow();
  await service.refresh(owner, player, demoFilter);
  const data = {
    source: "DEMO" as const,
    role: "TOP" as const,
    championId: 86,
    category: "Signature" as const,
    reason: "HLV đã xem lịch sử.",
  };
  await expect(service.read(other, player, "DEMO")).rejects.toMatchObject({ status: 404 });
  await expect(service.refresh(other, player, demoFilter)).rejects.toMatchObject({ status: 404 });
  await expect(service.classify(other, player, data)).rejects.toMatchObject({ status: 404 });
  await expect(service.classify(owner, player, { ...data, championId: 9999999 })).rejects.toMatchObject({
    status: 404,
  });
  await Promise.all([service.classify(owner, player, data), service.refresh(owner, player, demoFilter)]);
  const champ = (await service.read(owner, player, "DEMO", "TOP")).profiles[0].pool.find((c) => c.id === 86)!;
  expect(champ.decision).toMatchObject({ category: "Signature", actor: owner, reason: data.reason });
  expect(champ.category).not.toBe("Signature");
  await service.refresh(owner, player, { ...demoFilter, patch: "99.99" });
  expect((await service.read(owner, player, "DEMO", "TOP")).profiles[0].pool).toEqual([]);
  await service.refresh(owner, player, demoFilter);
  expect(
    (await service.read(owner, player, "DEMO", "TOP")).profiles[0].pool.find((c) => c.id === 86)?.decision,
  ).toEqual(champ.decision);
  await expect(
    db.playerRoleProfile.updateMany({ where: { playerId: player }, data: { ownerId: other } }),
  ).rejects.toMatchObject({ code: "P2003" });
});
