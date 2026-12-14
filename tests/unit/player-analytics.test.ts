import { expect, it } from "vitest";
import { normalize, composite, consistency, effectiveSample, sampleConfidence } from "@/engines/player/math";
import { performanceMetrics } from "@/engines/player/performance";
import { rankedOverview } from "@/engines/player/overview";
import { calculateProfiles } from "@/engines/player/profile";
import { timelineMetrics } from "@/engines/player/timeline";
import { analyticsGame, cutoff, demoFilter } from "../../prisma/fixtures/player-analytics";

const top = (games: ReturnType<typeof analyticsGame>[]) => calculateProfiles(games, demoFilter, cutoff)[0];
it("clamps and inverts fixed bounds, rejects invalid bounds, distinguishes absent values and zero", () => {
  expect([-10, 10, 15, 20, 30].map((x) => normalize(x, [10, 20]))).toEqual([0, 0, 50, 100, 100]);
  expect(normalize(0, [0, 1], true)).toBe(100);
  for (const x of [null, NaN, Infinity]) expect(normalize(x, [0, 1])).toBeNull();
  expect(() => normalize(1, [1, 1])).toThrow();
  expect(
    composite([
      { value: 0, weight: 0.6 },
      { value: null, weight: 0.4 },
    ]),
  ).toEqual({ score: 0, coverage: 0.6 });
  expect(
    composite([
      { value: 99, weight: 0.59 },
      { value: null, weight: 0.41 },
    ]).score,
  ).toBeNull();
});
it("extracts KDA with zero deaths and omits KP when the team has no kills", () => {
  const g = analyticsGame();
  g.slots.forEach((p) => (p.stats!.kills = 0));
  g.slots[0].stats!.deaths = 0;
  const metrics = top([g]).history[0].metrics;
  expect(metrics.find((m) => m.metric === "kda")?.raw).toBe(5);
  expect(metrics.find((m) => m.metric === "kp")?.raw).toBeNull();
  expect(metrics.find((m) => m.metric === "deathsPm")?.score).toBe(100);
});
it("assigns events at minute 15 and 25 to the next phase and accepts the GD15 frame", () => {
  const g = analyticsGame();
  g.frames.forEach((f) => (f.events = []));
  for (const [minute, killer] of [
    [14, 1],
    [15, 2],
    [25, 1],
  ])
    g.frames[minute].events.push({
      timestamp: minute * 60000,
      type: "CHAMPION_KILL",
      killerId: killer,
      assistingParticipantIds: [],
    });
  const result = timelineMetrics(g, g.slots[0], "TOP");
  expect(result.gd15).toBe(1200);
  expect(result.phases.early).toBeCloseTo(84);
  expect(result.phases.mid).toBeCloseTo(44);
  expect(result.phases.late).toBeCloseTo(84);
  g.duration = 1500;
  g.frames = g.frames.slice(0, 26);
  expect(timelineMetrics(g, g.slots[0], "TOP").phases.late).toBeNull();
  g.frames.splice(5, 1);
  expect(timelineMetrics(g, g.slots[0], "TOP").phases.early).toBeNull();
  g.frames = [];
  expect(top([g]).phases.early).toEqual({ score: null, games: 0 });
});
it("separates Flex roles, limits, patch, queue, source, unknown roles, short and unfinished games", () => {
  const a = analyticsGame(),
    b = analyticsGame(1, "SUPPORT");
  const otherPatch = { ...a, id: "old", patch: "16.22" };
  const unknown = analyticsGame(4);
  unknown.slots[0].role = null;
  const input = [
    b,
    a,
    { ...a, id: "wrong", queueId: 450 },
    { ...a, id: "real", source: "RIOT" as const },
    { ...a, id: "short", duration: 299 },
    unknown,
    otherPatch,
    { ...a, id: "future", playedAt: "2026-12-06T23:59:00.000Z" },
  ];
  const filters = { ...demoFilter, patch: "16.23" };
  const profiles = calculateProfiles(input, filters, cutoff);
  expect(profiles.map((p) => p.sample)).toEqual([1, 0, 0, 0, 1]);
  expect(profiles[0].performance).not.toBe(profiles[4].performance);
  expect(calculateProfiles(input.reverse(), filters, cutoff)).toEqual(profiles);
  expect(calculateProfiles(input, { ...filters, limit: 1 }, cutoff)[4].sample).toBe(0);
});
it("uses unweighted population variance, distinguishes sparse samples and discounts old matches", () => {
  expect(consistency([100, 80, 80, 80])).toBeNull();
  expect(consistency([0, 0, 50, 100, 100])).toBeCloseTo(10.5573);
  expect(effectiveSample([1, 0.5])).toBeCloseTo(1.8);
  const games = Array.from({ length: 5 }, (_, i) => analyticsGame(i));
  const p = top(games);
  expect(p.consistency).toBe(100);
  expect(p.confidence).toBe("LOW");
  expect(p.effectiveSample).toBeLessThan(5);
  expect(top(games.slice(0, 4)).confidence).toBe("INSUFFICIENT");
  games.forEach((g) => (g.playedAt = "2026-10-08T00:00:00.000Z"));
  const old = top(games);
  expect(old.confidence).toBe("INSUFFICIENT");
  expect(old.history[0].weight).toBe(0.25);
});
it("classifies champion pools from scored games, shows raw and smoothed WR and missing outcomes", () => {
  const games = Array.from({ length: 15 }, (_, i) => analyticsGame(i));
  for (const g of games.slice(0, 10)) {
    Object.assign(g.slots[0].stats!, {
      kills: 20,
      assists: 20,
      deaths: 0,
      goldEarned: 20000,
      totalMinionsKilled: 300,
      totalDamageDealtToChampions: 60000,
      visionScore: 80,
      wardsPlaced: 30,
    });
  }
  for (const g of games.slice(10)) {
    g.championId = 900005;
    g.winningSide = null;
  }
  expect(top(games.slice(0, 11)).pool[0].oneTrick).toBe(false);
  const p = top(games);
  expect(p.pool[0]).toMatchObject({
    category: "Signature",
    games: 10,
    wins: 10,
    winRate: 1,
    adjustedWinRate: 0.75,
    oneTrick: true,
  });
  expect(p.pool[0].pickRate).toBeCloseTo(10 / 15);
  expect(p.pool[1].winRate).toBeNull();
  expect(top(games.slice(0, 5)).pool[0].category).toBe("Comfort");
  const missing = analyticsGame();
  missing.slots[0].stats = null;
  missing.frames = [];
  expect(top([missing])).toMatchObject({
    sample: 1,
    valid: 0,
    performance: null,
    coverage: 0,
    pool: [{ category: null }],
  });
});
it("uses only credited objective events and a unique lane opponent", () => {
  const g = analyticsGame(0, "JUNGLE");
  const result = calculateProfiles([g], demoFilter, cutoff)[1].history[0];
  expect(result.metrics.find((m) => m.metric === "earlyObjectives")?.raw).toBe(1);
  g.frames.forEach((f) => {
    f.events = f.events.filter((e) => e.type !== "ELITE_MONSTER_KILL");
  });
  expect(timelineMetrics(g, g.slots[1], "JUNGLE").objectives).toBeNull();
  g.slots[6].role = "TOP";
  expect(timelineMetrics(g, g.slots[0], "TOP").gd15).toBeNull();
});

it("uses recency and caps large input at twenty without inflating confidence", () => {
  const fresh = analyticsGame(), old = analyticsGame(30);
  old.slots[0].stats!.goldEarned = 0;
  const profile = top([old, fresh]);
  const [first, second] = profile.history;
  expect(second.weight / first.weight).toBeCloseTo(0.5);
  expect(profile.performance).toBeCloseTo((first.score! + 0.5 * second.score!) / 1.5, 3);
  const games = Array.from({length:30}, (_,i) => analyticsGame(i));
  expect(top(games.slice(0,15)).confidence).toBe("MEDIUM");
  const capped=top(games);
  expect(capped.confidence).toBe("MEDIUM");
  expect(capped.sample).toBe(20);
  expect(capped.history.map(g=>g.id).sort()).toEqual(games.slice(0,20).map(g=>g.id).sort());
  expect(sampleConfidence(30)).toBe("HIGH");
});

it("shows the available raw weight while withholding a score when the role's core is missing", () => {
  const game = analyticsGame(0,"SUPPORT");
  game.slots[4].stats!.visionScore = null;
  const profile = calculateProfiles([game], demoFilter, cutoff)[4];
  expect(profile.coverage).toBeCloseTo(0.79);
  expect(profile.performance).toBeNull();
  expect(profile.components.vision.score).toBeNull();
});

it("keeps historical snapshots without K/D/A usable and separates missing results from defeats", () => {
  const solo = analyticsGame();
  const ranked = { ...analyticsGame(2, "SUPPORT"), queueId: 440, winningSide: null };
  const profiles = calculateProfiles([solo, ranked], { ...demoFilter, queueId: 440 }, cutoff);
  const game = profiles[4].history[0];
  delete game.kills;
  game.playedAt = "2026-12-06T18:00:00.000Z";
  expect(rankedOverview(profiles).activity[0]).toEqual({ startHour: 0, games: 1 });
  expect(rankedOverview(profiles)).toMatchObject({ games: 1, wins: 0, losses: 0, winRate: null,
    kda: null, kdaGames: 0, csPerMinute: { count: 1 }, recent: [{ id: ranked.id, win: null }] });
});

it("summarizes sides, weekday rollover, champion classes and multikills with missing counters", () => {
  const game = analyticsGame();
  game.championId = 86;
  game.playedAt = "2026-12-05T18:00:00.000Z";
  game.slots[0].stats!.doubleKills = 0;
  game.slots[0].stats!.pentaKills = 1;
  const result = rankedOverview(calculateProfiles([game], demoFilter, cutoff));
  expect(result.duration).toBe(1800);
  expect(result.weekdays[6]).toMatchObject({ games: 1, wins: 1 });
  expect(result.sides[0]).toMatchObject({ games: 1, results: 1, wins: 1 });
  expect(result.doubleKills).toEqual({ total: 0, count: 1 });
  expect(result.tripleKills).toEqual({ total: null, count: 0 });
  expect(result.pentaKills).toEqual({ total: 1, count: 1 });
  expect(result.classes).toEqual([{ name: "Fighter", count: 1 }]);
});

it("maps raw performance metrics to seven display axes while keeping null, zero and overflow", () => {
  const overview = rankedOverview([]);
  overview.kda = 12;
  overview.kdaGames = 1;
  overview.visionPerMinute = {mean:0,count:1};
  const metrics = performanceMetrics(overview);
  expect(metrics).toHaveLength(7);
  expect(metrics[0]).toMatchObject({value:12,score:100,count:1});
  expect(metrics[1]).toMatchObject({value:null,score:null,count:0});
  expect(metrics[6]).toMatchObject({value:0,score:0,count:1});
});

it("uses observable objective participation while exposing unknown assistance separately", () => {
  const game = analyticsGame();
  game.frames.forEach((f) => { f.events = []; });
  game.frames[10].events = [
    {type:"ELITE_MONSTER_KILL",timestamp:600000,killerId:2},
    {type:"BUILDING_KILL",timestamp:600001,killerId:2,assistingParticipantIds:[]},
    {type:"ELITE_MONSTER_KILL",timestamp:600002,killerId:1},
    {type:"ELITE_MONSTER_KILL",timestamp:600003,killerId:6,assistingParticipantIds:[]},
  ];
  expect(timelineMetrics(game,game.slots[0],"TOP")).toMatchObject({
    objectives:0.5, objectiveEvidence:{value:0.5,observed:2,credited:1,unknown:1},
  });
  game.frames[10].events = [{type:"BUILDING_KILL",timestamp:600001,killerId:2}];
  expect(timelineMetrics(game,game.slots[0],"TOP").objectives).toBeNull();
  game.frames[10].events[0].assistingParticipantIds = [];
  expect(timelineMetrics(game,game.slots[0],"TOP").objectives).toBe(0);
});
