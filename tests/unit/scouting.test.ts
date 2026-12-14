import { expect, it } from "vitest";
import { analyticsGame, cutoff, demoFilter } from "../../prisma/fixtures/player-analytics";
import { scoutPlayer, teamResults, type TeamGame } from "@/engines/scouting/report";
import { normalizeMatch } from "@/integrations/riot/contracts";
import { sampleMatch, fixtureIds } from "../fixtures/riot";

it("counts matches with a death strictly before 15 minutes only over complete usable timelines", () => {
  const games = Array.from({ length: 7 }, (_, i) => analyticsGame(i));
  for (const g of games) for (const f of g.frames) f.events = [];
  games[0].frames[15].events = [899999, 720000].map((timestamp) => ({
    type: "CHAMPION_KILL",
    timestamp,
    victimId: 1,
  }));
  games[1].frames[15].events = [{ type: "CHAMPION_KILL", timestamp: 900000, victimId: 1 }];
  games[3].frames = [];
  games[4].frames.splice(5, 1);
  games[5].frames[10].events = [{ type: "CHAMPION_KILL", timestamp: 600000 }];
  games[6].duration = 899;
  const [report] = scoutPlayer(games, demoFilter, cutoff);
  expect(report.deaths).toEqual({ count: 1, total: 3, rate: 1 / 3 });
  expect(scoutPlayer([games[3]], demoFilter, cutoff)[0].deaths).toEqual({ count: 0, total: 0, rate: null });
});
it("reuses the role pool with the 10 games, 40%, five peer games and relative performance thresholds", () => {
  const games = Array.from({ length: 26 }, (_, i) => analyticsGame(i));
  for (const g of games.slice(10)) {
    g.championId = 900005;
    g.slots[0].stats = {
      ...g.slots[0].stats!,
      kills: 0,
      assists: 0,
      deaths: 24,
      totalDamageDealtToChampions: 0,
      goldEarned: 2000,
    };
  }
  const main = (rows: typeof games) =>
    scoutPlayer(rows, demoFilter, cutoff)[0].threats.find((c) => c.id === 900004)!;
  const c = main(games.slice(0, 25));
  expect(c).toMatchObject({ oneTrick: true, games: 10, peerGames: 10, pickRate: 0.5 });
  expect(c.threat).toBeCloseTo(40 * c.pickRate + 30 * c.adjustedWinRate! + 0.3 * c.performance!, 3);
  expect(main(games)).toEqual(c);
  expect(main(games.slice(1, 20)).oneTrick).toBe(false);
  expect(main(games.slice(0, 14)).oneTrick).toBe(false);
  const equal = games.slice(0, 15).map((g, i) => ({ ...analyticsGame(i), championId: g.championId }));
  expect(main(equal).oneTrick).toBe(false);
  games[0].winningSide = null;
  expect(main([games[0]]).threat).toBeNull();
});
it("keeps lane, resources and phase observations tied to the role and rejects unknown positions and foreign windows", () => {
  const games = Array.from({ length: 6 }, (_, i) => analyticsGame(i));
  for (const g of games) {
    g.frames[15].participantFrames["1"].totalGold = 4500;
    g.frames[15].participantFrames["6"].totalGold = 5000;
    g.slots[0].stats!.goldEarned = 30000;
    g.slots[0].stats!.totalDamageDealtToChampions = 60000;
  }
  games[5].slots[5].role = null;
  const extra = analyticsGame(7, "MID");
  extra.frames = [];
  const unknown = analyticsGame(8);
  unknown.slots[0].role = null;
  const [top, mid] = scoutPlayer(
    [
      ...games,
      extra,
      unknown,
      { ...games[0], queueId: 440 },
      { ...games[0], id: "future", playedAt: cutoff },
    ],
    demoFilter,
    cutoff,
  );
  expect(top).toMatchObject({
    role: "TOP",
    sample: 6,
    deficit: { count: 5, total: 5, rate: 1 },
    medianGd15: -500,
    laneWeakness: true,
    hypothesis: "CARRY",
    resourceGames: 6,
    phases: { early: { games: 6 } },
  });
  expect(mid).toMatchObject({
    role: "MID",
    sample: 1,
    medianGd15: null,
    laneWeakness: null,
    hypothesis: null,
  });
  expect(scoutPlayer(games, { ...demoFilter, source: "RIOT" }, cutoff)).toEqual([]);
});
it("accepts Flex details only when explicitly requested and preserves the Solo/Duo default", () => {
  const raw = sampleMatch(fixtureIds[0]);
  raw.info.queueId = 440;
  expect(normalizeMatch(raw, fixtureIds[0], "fixture-puuid-0")).toBeNull();
  expect(normalizeMatch(raw, fixtureIds[0], "fixture-puuid-0", 440)?.queueId).toBe(440);
});

it("measures jungle GD15 independently of the metrics weighted in the jungle profile", () => {
  const games = Array.from({ length: 5 }, (_, i) => analyticsGame(i, "JUNGLE"));
  for (const game of games) {
    game.frames[15].participantFrames["2"].totalGold = 4500;
    game.frames[15].participantFrames["7"].totalGold = 5000;
  }
  const jungle = () => scoutPlayer(games, demoFilter, cutoff)[0];
  expect(jungle()).toMatchObject({ role: "JUNGLE", medianGd15: -500, deficit: { count: 5, total: 5 }, laneWeakness: true });
  games[0].frames.splice(15, 1);
  games[1].slots[5].role = "JUNGLE";
  expect(jungle()).toMatchObject({ medianGd15: -500, deficit: { total: 3 }, laneWeakness: null });
});

it.each([
  [6249, 4688, null], [4, 3, "CARRY"], [15001, 21250, null], [12, 17, "WEAK_SIDE"],
] as const)("applies resource thresholds before rounding (%i versus four allies with %i)", (own, ally, expected) => {
  const games = Array.from({ length: 5 }, (_, i) => analyticsGame(i));
  for (const g of games) for (const s of g.slots) {
    s.stats!.goldEarned = s.stats!.totalDamageDealtToChampions = s.slot === g.ownSlot ? own : ally;
  }
  expect(scoutPlayer(games, demoFilter, cutoff)[0].hypothesis).toBe(expected);
});

it("bases Flex result confidence on known outcomes, coverage and recency at the snapshot time", () => {
  const games: TeamGame[] = Array.from({ length: 30 }, (_, i) => ({
    id: String(i), at: "2026-12-01T00:00:00.000Z", win: true, patch: "16.23", side: "BLUE",
    members: [], goldLeader: null, damageLeader: null,
  }));
  expect(teamResults(games, cutoff)).toMatchObject({confidence:"MEDIUM",results:{total:20}});
  expect(teamResults(games, "2027-03-01T00:00:00.000Z").confidence).toBe("LOW");
  expect(teamResults(games, "2026-12-31T00:00:00.000Z").confidence).toBe("MEDIUM");
  const unknown = games.slice(0, 8).map((g) => ({ ...g, id:"unknown"+g.id, at:"2026-12-02T00:00:00.000Z", win: null }));
  expect(teamResults([...games, ...unknown], cutoff)).toMatchObject({ confidence: "INSUFFICIENT", results: { total: 12 } });
  expect(teamResults(unknown, cutoff)).toMatchObject({ confidence: "INSUFFICIENT", results: { total: 0, rate: null } });
});
