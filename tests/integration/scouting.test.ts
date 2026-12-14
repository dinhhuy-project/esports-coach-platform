import { fixturePreparationData } from "../fixtures/tournament-db";
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { timelinePayload } from "@/engines/player/types";
import { statsSchema } from "@/integrations/riot/contracts";
import { matchHistory } from "@/modules/sync/history";
import { updatePlayer, deletePlayer } from "@/modules/players/service";
import { LineupService } from "@/modules/lineups/service";
import { pairKey } from "@/engines/lineup/synergy";
import { AnalyticsService } from "@/modules/analytics/service";
import { ScoutingService } from "@/modules/scouting/service";
import { SyncService } from "@/modules/sync/service";
import { seedScoutingDemo } from "../../prisma/scouting-demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { fixtureSource, sampleMatch } from "../fixtures/riot";
import { testDatabaseUrl } from "../database";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => db }));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const svc = new ScoutingService(db),
  filter = { source: "DEMO" as const, limit:20, patch: null };
// The sync suite owns and removes its own catalog fixture concurrently.
const scoutingChampion = 910061;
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
    await db.champion.deleteMany({ where: { id: scoutingChampion, slug: "Fixture" } });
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
  expect((await svc.generate(owner, home, filter)).evidence.players).toEqual([]);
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
    data: await fixturePreparationData(db, owner, home, opponent),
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
  const source = fixtureSource(scoutingChampion);
  const fixtureId = "VN2_76006";
  const idsRequest = vi
    .spyOn(source, "ids")
    .mockResolvedValue([fixtureId, fixtureId, "VN2_76007", "VN2_76008"]);
  vi.spyOn(source, "match").mockImplementation(async (_platform, id) => {
    const m = sampleMatch(id, scoutingChampion);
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
    job = await service.create(user, players[0], 20, 440);
  await expect(service.create(user, players[0], 20)).rejects.toMatchObject({ status: 409 });
  expect(await service.run(user, job.id)).toMatchObject({ status: "PENDING", queueId: 440, stored: 2 });
  expect(await new SyncService(db, source).run(user, job.id)).toMatchObject({
    status: "COMPLETED",
    queueId: 440,
    stored: 2,
    skipped: 1,
  });
  expect(idsRequest).toHaveBeenCalledWith("VN2", "fixture-puuid-0", 20, 440);
  const { evidence } = await svc.generate(user, team.id, { ...filter, source: "RIOT" });
  expect(evidence.team.games.map((g) => g.id)).toEqual([fixtureId]);
  expect(evidence.players.every((p) => !p.roles.length)).toBe(true);
});

async function riotRoster() {
  const ownerId = await account();
  const team = await db.team.create({ data: { ownerId, name: "Riot", region: "VN", kind: "OPPONENT" } });
  const add = async (gameName: string, puuid: string | null = null) => {
    const player = await db.player.create({ data: {
      ownerId, displayName: gameName, gameName, tagLine: "VN", platform: "VN2", puuid,
    } });
    await db.teamRoster.create({ data: {
      ownerId, teamId: team.id, teamKind: "OPPONENT", playerId: player.id, eligibleRoles: [],
    } });
    return player.id;
  };
  const source = fixtureSource(scoutingChampion);
  vi.spyOn(source, "ids").mockResolvedValue(["VN2_70001"]);
  const sync = new SyncService(db, source);
  return { ownerId, add, team, run: async (id: string) => sync.run(ownerId, (await sync.create(ownerId, id, 20)).id),
    report: () => svc.generate(ownerId, team.id, { ...filter, source: "RIOT" }) };
}

it("requires evidence for a changed Riot ID, rejects a different account and accepts a verified rename", async () => {
  const roster = await riotRoster();
  const id = await roster.add("One");
  await roster.run(id);
  const original = await roster.report();
  expect(original.evidence.players[0]).toMatchObject({ riotId: "One#VN", roles: [{ sample: 1 }] });
  const rename = (gameName: string) => db.player.update({ where: { id }, data: { gameName } });
  await rename("Two");
  expect((await roster.report()).evidence.players[0].riotId).toBeNull();
  expect(await roster.run(id)).toMatchObject({ status: "FAILED", errorCode: "IDENTITY_CHANGED" });
  await expect(roster.report()).rejects.toMatchObject({ status: 409, code: "IDENTITY_CHANGED" });
  await rename("OneRenamed");
  expect(await roster.run(id)).toMatchObject({ status: "COMPLETED" });
  expect((await roster.report()).evidence.players[0]).toMatchObject({ riotId: "OneRenamed#VN", roles: [{ sample: 1 }] });
  expect(await svc.read(roster.ownerId, roster.team.id, original.id)).toEqual(original.evidence);
});

it("resolves a previously unlinked Solo slot within the owner and counts it once after reimport", async () => {
  const roster = await riotRoster(), foreign = await riotRoster();
  const first = await roster.add("One");
  await roster.run(first);
  const second = await roster.add("Two", "fixture-puuid-1");
  const foreignId = await foreign.add("Two", "fixture-puuid-1");
  const history = async () => (await matchHistory(roster.ownerId, second, 1)).matches.map(p => p.match.externalMatchId);
  expect(await history()).toEqual(["VN2_70001"]);
  expect((await matchHistory(foreign.ownerId, foreignId, 1)).matches).toEqual([]);
  const player = async () => (await roster.report()).evidence.players.find(p => p.id === second);
  expect(await player()).toMatchObject({ riotId: null, roles: [{ role: "JUNGLE", sample: 1 }] });
  expect((await foreign.report()).evidence.players[0].roles).toEqual([]);
  await roster.run(second);
  expect(await player()).toMatchObject({ riotId: "Two#VN", roles: [{ role: "JUNGLE", sample: 1 }] });
  expect(await history()).toEqual(["VN2_70001"]);
});

it("seeds ten distinct champion picks and derives the scoreboard from the synthetic kill events", async () => {
  const matches = await db.match.findMany({ where: { ownerId: owner, source: "DEMO" }, include: {
    participants: { orderBy: { participantSlot: "asc" } }, timeline: true,
  } });
  expect(matches).toHaveLength(19);
  for (const m of matches) {
    expect(new Set(m.participants.map(p => p.championId)).size).toBe(10);
    if (!m.timeline) continue;
    const kills = timelinePayload.parse(m.timeline.payload).frames.flatMap(f => f.events.filter(e => e.type === "CHAMPION_KILL"));
    for (const e of kills) {
      const killer = m.participants[e.killerId! - 1], victim = m.participants[e.victimId! - 1];
      expect(killer.side).not.toBe(victim.side);
      for (const a of e.assistingParticipantIds ?? []) {
        expect(a).not.toBe(killer.participantSlot);
        expect(m.participants[a - 1].side).toBe(killer.side);
      }
    }
    for (const p of m.participants) expect(statsSchema.parse(p.stats)).toMatchObject({
      kills: kills.filter(e => e.killerId === p.participantSlot).length,
      deaths: kills.filter(e => e.victimId === p.participantSlot).length,
      assists: kills.filter(e => e.assistingParticipantIds?.includes(p.participantSlot)).length,
    });
  }
});

it("keeps a previously confirmed Riot report readable and requires regeneration for its first confirmation", async () => {
  const roster = await riotRoster();
  await roster.run(await roster.add("One"));
  const { evidence } = await roster.report();
  const oldEvidence = { ...evidence, version: "scouting-1.0.0" };
  const old = await db.scoutingReport.create({ data: {
    ownerId: roster.ownerId, opponentId: roster.team.id, computedAt: new Date(evidence.asOf), evidence: oldEvidence,
  } });
  const team = await db.team.create({ data: { ownerId: roster.ownerId, region: "VN", name: "Home", kind: "HOME" } });
  const data = await fixturePreparationData(db, roster.ownerId, team.id, roster.team.id);
  const unconfirmed = await db.matchupPreparation.create({ data });
  await expect(svc.attach(roster.ownerId, unconfirmed.id, old.id)).rejects.toMatchObject({ status: 409, code: "SCOUTING_REFRESH_REQUIRED" });
  const pinned = await db.matchupPreparation.create({ data: { ...data, scoutingId: old.id } });
  expect(await svc.attach(roster.ownerId, pinned.id, old.id)).toMatchObject({ reportId: old.id });
  expect(await svc.read(roster.ownerId, roster.team.id, old.id)).toEqual(oldEvidence);
  // Current-version historical reports with a larger window stay readable,
  // but cannot become new preparation evidence until regenerated.
  const oversizedEvidence = { ...evidence, filters: { ...evidence.filters, limit: 50 } };
  const oversized = await db.scoutingReport.create({ data: {
    ownerId: roster.ownerId, opponentId: roster.team.id, computedAt: new Date(evidence.asOf), evidence: oversizedEvidence,
  } });
  await expect(svc.attach(roster.ownerId, unconfirmed.id, oversized.id)).rejects.toMatchObject({ status: 409, code: "WINDOW_CHANGED" });
  expect(await svc.read(roster.ownerId, roster.team.id, oversized.id)).toEqual(oversizedEvidence);
  const historical = await db.matchupPreparation.create({ data: { ...data, scoutingId: oversized.id } });
  expect(await svc.attach(roster.ownerId, historical.id, oversized.id)).toMatchObject({ reportId: oversized.id });

});

it("repairs only the old synthetic fixture in place and leaves the confirmed snapshot intact on reseed", async () => {
  const match = await db.match.findUniqueOrThrow({ where: { ownerId_externalMatchId: { ownerId: owner, externalMatchId: "M06_DEMO_000" } } });
  const slots = { ownerId: owner, matchId: match.id };
  await db.matchParticipant.updateMany({ where: { ...slots, participantSlot: { gt: 1 } }, data: { championId: 24 } });
  await db.matchParticipant.updateMany({ where: { ...slots, participantSlot: 1 }, data: { stats: { kills: 999 } } });
  const old = await svc.generate(owner, opponent, filter);
  const prep = await db.matchupPreparation.create({ data: await fixturePreparationData(db, owner, home, opponent) });
  await svc.attach(owner, prep.id, old.id);
  for (let i = 0; i < 2; i++) expect(await seedScoutingDemo(db, owner)).toEqual({ opponentId: opponent, ids });
  const restored = await db.matchParticipant.findMany({ where: slots, orderBy: { participantSlot: "asc" } });
  expect(new Set(restored.map(s => s.championId)).size).toBe(10);
  expect(statsSchema.parse(restored[0].stats).kills).toBeLessThan(31);
  expect(await db.match.count({ where: { ownerId: owner, source: "DEMO" } })).toBe(19);
  expect(await svc.read(owner, opponent, old.id)).toEqual(old.evidence);
});

it("retains a stored pair observation when a teammate joins after import", async () => {
  const roster = await riotRoster(), source = { source: "RIOT" as const, patch: null };
  const one = await roster.add("One");
  await roster.run(one);
  const two = await roster.add("Two", "fixture-puuid-1");
  const team = await db.team.create({ data: { ownerId: roster.ownerId, name: "Home", kind: "HOME", region: "VN" } });
  const memberships = [[one, "TOP"], [two, "JUNGLE"]] as const;
  for (const [i, [playerId, role]] of memberships.entries()) {
    await db.teamRoster.create({ data: { ownerId: roster.ownerId, teamId: team.id, teamKind: "HOME",
      primaryRole: role, eligibleRoles: [role], homeSlot: i + 1, playerId } });
  }
  const matrix = new LineupService(db);
  const observed = async () => (await matrix.matrix(roster.ownerId, team.id, source)).pairs[pairKey(one, "TOP", two, "JUNGLE")];
  expect(await observed()).toMatchObject({ games: 1, kills: { joint: 1, total: 1 } });
  await roster.run(two);
  expect(await observed()).toMatchObject({ games: 1, kills: { joint: 1, total: 1 } });
});

it("protects an account with stored PUUID evidence before its first personal sync", async () => {
  const roster = await riotRoster();
  await roster.run(await roster.add("One"));
  const player = await db.player.create({ data: { ownerId: roster.ownerId, displayName: "Two", gameName: "Two",
    tagLine: "VN", platform: "VN2", puuid: "fixture-puuid-1" } });
  const forbidden = { displayName: "Should not save", puuid: "another-puuid" };
  await expect(updatePlayer(roster.ownerId, player.id, forbidden)).rejects.toMatchObject({ status: 422, code: "INVALID_INPUT" });
  expect(await db.player.findUniqueOrThrow({where:{id:player.id}})).toMatchObject({displayName:"Two",puuid:"fixture-puuid-1"});
  await expect(deletePlayer(roster.ownerId, player.id)).rejects.toMatchObject({ status: 409, code: "RESOURCE_IN_USE" });
});
