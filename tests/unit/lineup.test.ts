import { expect, it } from "vitest";
import { roles } from "@/config/player-analytics";
import { objectives } from "@/config/lineup";
import { pairKey, pairMatrix, pairScore, type SharedGame } from "@/engines/lineup/synergy";
import { generate, ranked, comparison } from "@/engines/lineup/generate";
import { squad, profile } from "../fixtures/lineup";
it("rejects generating fresh lineups from a legacy oversized context",()=>{
  expect(()=>generate({...squad(),limit:50})).toThrow("current match window");
});
it("canonicalizes 15 pairs and counts only distinct same-side games in the assigned roles", () => {
  const ctx = squad(),
    [top, jg] = ctx.members;
  expect(Object.keys(ctx.pairs)).toHaveLength(15);
  const game: SharedGame = {
    id: "one",
    winner: "BLUE",
    slots: [
      { slot: 1, id: top.id, role: "TOP", side: "BLUE" },
      { slot: 2, id: jg.id, role: "JUNGLE", side: "BLUE" },
      { slot: 3, id: null, role: "MID", side: "BLUE" },
    ],
    credits: [
      { kind: "kills", killer: 1, assists: [2] },
      { kind: "kills", killer: 3, assists: [] },
      { kind: "objectives", killer: 2, assists: [1] },
    ],
  };
  const games = [
    game,
    game,
    { ...game, id: "enemy", slots: [game.slots[0], { ...game.slots[1], side: "RED" as const }] },
    { ...game, id: "flex", slots: [game.slots[0], { ...game.slots[1], role: "MID" as const }] },
  ];
  const s = pairScore(top, "TOP", jg, "JUNGLE", games);
  expect(s).toEqual(pairScore(jg, "JUNGLE", top, "TOP", [...games].reverse()));
  expect(s).toMatchObject({
    games: 1,
    wins: 1,
    matchIds: ["one"],
    kills: { total: 2, joint: 1 },
    objectives: { total: 1, joint: 1 },
    label: "BLENDED",
    predicted: 65,
  });
  const observed = (0.3 * 100 * 6) / 11 + 0.25 * 50 + 0.2 * 100 + 0.25 * 65;
  expect(s.observed).toBeCloseTo(observed, 3);
  expect(s.combined).toBeCloseTo((observed + 650) / 11, 3);
  expect(pairScore(top, "TOP", jg, "JUNGLE", []).label).toBe("PREDICTED");
  top.profiles = {};
  expect(pairScore(top, "TOP", jg, "JUNGLE", games).label).toBe("OBSERVED");
  expect(pairScore(top, "TOP", jg, "JUNGLE", [])).toMatchObject({
    label: "PRIOR_ONLY",
    combined: 50,
    observed: null,
    predicted: null,
  });
  expect(pairKey(top.id, "TOP", jg.id, "JUNGLE")).not.toBe(pairKey(top.id, "MID", jg.id, "JUNGLE"));
});

it("reproduces the three objective formulas independently and changes the winner with priorities", () => {
  const ctx = squad();
  const a = ctx.members[0].profiles.TOP!,
    b = ctx.members[5].profiles.TOP!;
  a.performance = 95;
  b.performance = 45;
  a.consistency = 85;
  b.consistency = 65;
  a.signals.early.score = 5;
  b.signals.early.score = 95;
  for (const axis of ["vision", "objectives"] as const) {
    a.signals[axis].score = 30;
    b.signals[axis].score = 95;
  }
  ctx.pairs = pairMatrix(ctx.members, []);
  const options = generate(ctx).options;
  for (const o of options) {
    const bestTop = o.starters.TOP === ctx.members[0].id;
    const P = (260 + (bestTop ? 95 : 45)) / 5,
      C = (260 + (bestTop ? 85 : 65)) / 5,
      E = (260 + (bestTop ? 5 : 95)) / 5,
      V = (260 + (bestTop ? 30 : 95)) / 5;
    expect(o.ratings.DEFAULT.score).toBeCloseTo(
      0.35 * P + 0.35 * 65 + 0.2 * C + 0.05 * E + 0.03 * 65 + 0.02 * V,
      3,
    );
    expect(o.ratings.EARLY.score).toBeCloseTo(0.25 * P + 0.25 * 65 + 0.1 * C + 0.35 * E + 0.03 * 65 + 0.02 * V, 3);
    expect(o.ratings.CONTROL.score).toBeCloseTo(
      0.2 * P + 0.25 * 65 + 0.15 * C + 0.05 * E + 0.15 * 65 + 0.2 * V,
      3,
    );
  }
  expect(ranked(options, "DEFAULT")[0].starters.TOP).toBe("p0");
  expect(ranked(options, "EARLY")[0].starters.TOP).toBe("p5");
  expect(ranked(options, "CONTROL")[0].starters.TOP).toBe("p5");
  for (const m of ctx.members) for (const p of Object.values(m.profiles)) p.signals.early.games = 1;
  expect(generate(ctx).options[0].dimensions.early.score).toBeNull();
});

it("gives a concrete shortage when two required roles compete for the same player", () => {
  const ctx = squad();
  ctx.members[3].eligibleRoles = ["ADC", "SUPPORT"];
  ctx.members[4].eligibleRoles = ["TOP"];
  expect(generate(ctx)).toEqual({
    options: [],
    reason: "ADC / SUPPORT cần 2 cầu thủ khác nhau, hiện có 1 người phù hợp sau khi khóa.",
  });
});
it("matches an independent permutation oracle with flex and locks including bench", () => {
  const ctx = squad(true);
  const all = generate(ctx).options;
  expect(all).toHaveLength(720);
  for (const o of all) {
    expect(new Set([...Object.values(o.starters), o.bench]).size).toBe(6);
    expect(new Set(o.pairKeys).size).toBe(10);
  }
  ctx.members[2].eligibleRoles = ["MID", "SUPPORT"];
  ctx.locks = { ADC: "p4", BENCH: "p1" };
  // Generate permutations by insertion, then filter complete six-position tuples.
  let tuples: string[][] = [[]];
  for (const p of ctx.members)
    tuples = tuples.flatMap((t) =>
      Array.from({ length: t.length + 1 }, (_, i) => [...t.slice(0, i), p.id, ...t.slice(i)]),
    );
  const oracle = tuples.filter(
    (t) =>
      t[3] === "p4" &&
      t[5] === "p1" &&
      roles.every((r, i) => ctx.members.find((p) => p.id === t[i])!.eligibleRoles.includes(r)),
  );
  expect(
    generate(ctx)
      .options.map((o) => [...roles.map((r) => o.starters[r]), o.bench].join())
      .sort(),
  ).toEqual(oracle.map((t) => t.join()).sort());
});
it("explains infeasibility and keeps feasible insufficient-data lineups unranked", () => {
  const ctx = squad();
  ctx.locks = { TOP: "p0", BENCH: "p0" };
  expect(generate(ctx).reason).toMatch(/nhiều/);
  ctx.locks = {};
  for (const p of ctx.members) p.profiles = {};
  ctx.pairs = pairMatrix(ctx.members, []);
  const options = generate(ctx).options;
  expect(options).toHaveLength(2);
  for (const o of options)
    expect(o).toMatchObject({
      profileCount: 0,
      dimensions: { synergy: { score: null } },
      ratings: { DEFAULT: { score: null }, EARLY: { score: null }, CONTROL: { score: null } },
    });
  ctx.members[3].eligibleRoles = ["TOP"];
  expect(generate(ctx).options).toHaveLength(0);
  ctx.members.pop();
  expect(generate(ctx).reason).toMatch(/sáu/);
});
it("recalculates ten pairs per assignment, supports common winners and explains deltas", () => {
  const ctx = squad();
  ctx.members[5].profiles.TOP = profile(95);
  ctx.pairs = pairMatrix(ctx.members, []);
  const options = generate(ctx).options;
  const winner = ranked(options, "DEFAULT")[0],
    other = options.find((o) => o.key !== winner.key)!;
  for (const goal of objectives) expect(ranked(options, goal)[0].key).toBe(winner.key);
  expect(winner.bench).toBe("p0");
  expect(comparison(winner, other).dimensions.performance).toBe(6);
  expect(winner.dimensions.synergy.score!).toBeGreaterThan(other.dimensions.synergy.score!);
  const ties = generate(squad()).options;
  expect(ranked(ties.reverse(), "CONTROL")[0].starters.TOP).toBe("p0");
});

it("uses only twenty most recent distinct shared games even when more observations are supplied",()=>{
 const [top,jg]=squad().members;
 const games:SharedGame[]=Array.from({length:35},(_,i)=>({
  id:"window"+i,at:new Date(Date.UTC(2026,10,30-i)).toISOString(),winner:i<20?"BLUE":"RED",
  slots:[{slot:1,id:top.id,role:"TOP",side:"BLUE"},{slot:2,id:jg.id,role:"JUNGLE",side:"BLUE"}],credits:[],
 }));
 const result=pairScore(top,"TOP",jg,"JUNGLE",games.reverse());
 expect(result).toMatchObject({games:20,wins:20,results:20});
 expect(result.matchIds).toEqual(Array.from({length:20},(_,i)=>"window"+i).sort());
});
