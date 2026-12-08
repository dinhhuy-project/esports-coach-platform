import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { AnalyticsService } from "@/modules/analytics/service";
import { ScoutingService } from "@/modules/scouting/service";
import { SyncService } from "@/modules/sync/service";
import { seedScoutingDemo } from "../../prisma/scouting-demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { fixtureSource, sampleMatch } from "../fixtures/riot";
import { testDatabaseUrl } from "../database";
vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const svc = new ScoutingService(db),
  filter = { source: "DEMO" as const, limit: 50, patch: null };
const owners: string[] = [];
let owner: string, other: string, home: string, opponent: string, ids: string[];
async function account() {
  const a = await db.user.create({
    data: { email: crypto.randomUUID() + "@example.test", passwordHash: "disabled", isDemo: true },
  });
  owners.push(a.id);
  return a.id;
}
beforeAll(async () => {
  owner = await account();
  other = await account();
  home = (await db.team.create({ data: { ownerId: owner, name: "Home", region: "VN", kind: "HOME" } })).id;
  const setup = await seedScoutingDemo(db, owner);
  opponent = setup.opponentId;
  ids = setup.ids;
}, 30000);
afterAll(async () => {
  try {
    await removeLineupFixtures(db, owners);
  } finally {
    await db.$disconnect();
  }
});
it("separates independent solo profiles from verified five-player Flex evidence and preserves unavailable roles", async () => {
  expect((await seedScoutingDemo(db, owner)).ids).toEqual(ids);
  const a = await svc.generate(owner, opponent, filter);
  expect(a.evidence.players.find(p => p.id === ids[0])?.roles[0]).toMatchObject({
    role: "TOP",
    sample: 16,
    deaths: { total: 15, count: 8 },
  });
  expect(a.evidence.players.find(p => p.id === ids[4])).toMatchObject({ declaredRole: null, roles: [] });
  expect(a.evidence.team).toMatchObject({
    results: { count: 2, total: 2 },
    resourceSamples: 2,
    resourceLeaders: [{ playerId: ids[0], games: 2 }],
  });
  expect(a.evidence.team.games.map((g) => g.id)).toEqual(["M06_DEMO_016", "M06_DEMO_017"]);
  for (const f of [
    { ...filter, patch: "99.99" },
    { ...filter, source: "RIOT" as const },
  ]) {
    const { evidence } = await svc.generate(owner, opponent, f);
    expect(evidence.team).toMatchObject({ games: [], results: { total: 0, rate: null } });
    expect(evidence.players.every((p) => !p.roles.length)).toBe(true);
  }
  await expect(svc.generate(other, opponent, filter)).rejects.toMatchObject({ status: 404 });
  await expect(svc.generate(owner, home, filter)).rejects.toMatchObject({ status: 404 });
  await expect(svc.read(other, opponent, a.id)).rejects.toMatchObject({ status: 404 });
  await expect(
    db.teamRoster.create({
      data: {
        teamId: home,
        ownerId: owner,
        teamKind: "HOME",
        homeSlot: 1,
        playerId: ids[4],
        primaryRole: null,
        eligibleRoles: [],
      },
    }),
  ).rejects.toThrow();
});
it("attaches the reviewed immutable report once, verifies the nested opponent and retains evidence after refresh", async () => {
  const prep = await db.matchupPreparation.create({
    data: { teamId: home, opponentId: opponent, ownerId: owner },
  });
  const otherTeam = await db.team.create({
    data: { name: "Empty", ownerId: owner, kind: "OPPONENT", region: "VN" },
  });
  const wrong = await svc.generate(owner, otherTeam.id, filter);
  const first = await svc.generate(owner, opponent, filter),
    second = await svc.generate(owner, opponent, filter);
  await expect(svc.attach(owner, prep.id, wrong.id)).rejects.toMatchObject({ status: 404 });
  await expect(svc.read(owner, opponent, wrong.id)).rejects.toMatchObject({ status: 404 });
  await expect(svc.attach(other, prep.id, first.id)).rejects.toMatchObject({ status: 404 });
  await expect(
    db.matchupPreparation.update({ where: { id: prep.id }, data: { scoutingId: wrong.id } }),
  ).rejects.toMatchObject({ code: "P2003" });
  const race = await Promise.allSettled([
    svc.attach(owner, prep.id, first.id),
    svc.attach(owner, prep.id, second.id),
  ]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(race.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const pinned = (await db.matchupPreparation.findUniqueOrThrow({ where: { id: prep.id } })).scoutingId!;
  const before = pinned === first.id ? first.evidence : second.evidence;
  expect(await svc.attach(owner, prep.id, pinned)).toMatchObject({ reportId: pinned });
  await expect(
    db.scoutingReport.update({ where: { id: pinned }, data: { evidence: { modified: true } } }),
  ).rejects.toThrow();
  await expect(
    db.matchupPreparation.update({ where: { id: prep.id }, data: { scoutingId: null } }),
  ).rejects.toThrow();
  await db.player.update({ where: { id: ids[0] }, data: { displayName: "Tên vừa đổi" } });
  await new AnalyticsService(db).refresh(owner, ids[0], filter);
  expect((await svc.generate(owner, opponent, filter)).evidence.players.find(p => p.id === ids[0])?.name).toBe("Tên vừa đổi");
  expect(await svc.read(owner, opponent, pinned)).toEqual(before);
});
it("uses the same Riot checkpoint to resume a Flex job and only counts verified sides from imported participants", async () => {
  const user = await account(),
    team = await db.team.create({
      data: { ownerId: user, name: "Riot fixture", region: "VN", kind: "OPPONENT" },
    });
  const players = [];
  for (let i = 0; i < 5; i++) {
    const p = await db.player.create({
      data: {
        ownerId: user,
        displayName: "P" + i,
        gameName: "P" + i,
        tagLine: "VN",
        platform: "VN2",
        puuid: "fixture-puuid-" + i,
      },
    });
    await db.teamRoster.create({
      data: {
        ownerId: user,
        teamId: team.id,
        teamKind: "OPPONENT",
        playerId: p.id,
        primaryRole: null,
        eligibleRoles: [],
      },
    });
    players.push(p.id);
  }
  const source = fixtureSource();
  const fixtureId = "VN2_76006";
  const idsRequest = vi
    .spyOn(source, "ids")
    .mockResolvedValue([fixtureId, fixtureId, "VN2_76007", "VN2_76008"]);
  vi.spyOn(source, "match").mockImplementation(async (_platform, id) => {
    const m = sampleMatch(id);
    m.info.queueId = id === "VN2_76008" ? 420 : 440;
    if (id === "VN2_76007") {
      const rows = m.info.participants;
      [rows[4].puuid, rows[6].puuid] = [rows[6].puuid, rows[4].puuid];
    }
    return m;
  });
  const timeline = source.timeline;
  vi.spyOn(source, "timeline").mockImplementation(async (p, id) => {
    const payload = await timeline(p, id);
    if (id === "VN2_76007") {
      const rows = payload.info.participants;
      [rows[4].puuid, rows[6].puuid] = [rows[6].puuid, rows[4].puuid];
    }
    return payload;
  });
  const service = new SyncService(db, source),
    job = await service.create(user, players[0], 30, 440);
  await expect(service.create(user, players[0], 30)).rejects.toMatchObject({ status: 409 });
  expect(await service.run(user, job.id)).toMatchObject({ status: "PENDING", queueId: 440, stored: 2 });
  expect(await new SyncService(db, source).run(user, job.id)).toMatchObject({
    status: "COMPLETED",
    queueId: 440,
    stored: 2,
    skipped: 1,
  });
  expect(idsRequest).toHaveBeenCalledWith("VN2", "fixture-puuid-0", 30, 440);
  const { evidence } = await svc.generate(user, team.id, { ...filter, source: "RIOT" });
  expect(evidence.team.games.map((g) => g.id)).toEqual([fixtureId]);
  expect(evidence.players.every((p) => !p.roles.length)).toBe(true);
});
