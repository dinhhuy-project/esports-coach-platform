import { expect, it } from "vitest";
import { roles } from "@/config/player-analytics";
import { generate } from "@/engines/lineup/generate";
import { confirmationSchema } from "@/engines/lineup/types";
import { scoutPlayer, reportSchema, teamResults } from "@/engines/scouting/report";
import { evaluateTactics } from "@/engines/tactics/evaluate";
import { confirmedDraftSchema, editsSchema } from "@/engines/tactics/types";
import { rules, scoutingVersion } from "@/config/scouting";
import { asOf, squad } from "../fixtures/lineup";
import { analyticsGame, demoFilter } from "../../prisma/fixtures/player-analytics";

function fixture() {
  const ctx = squad(),
    option = generate(ctx).options[0];
  const lineup = confirmationSchema.parse({
    ...ctx,
    asOf,
    confirmedAt: asOf,
    revision: 1,
    objective: "DEFAULT",
    preparationId: crypto.randomUUID(),
    teamId: crypto.randomUUID(),
    opponentId: crypto.randomUUID(),
    optionId: crypto.randomUUID(),
    option,
    pairs: option.pairKeys.map((k) => ctx.pairs[k]),
  });
  // Only first-phase lane support qualifies. Keep neutral and scaling strategies out of this conflict.
  for (const m of lineup.members)
    for (const p of Object.values(m.profiles)) {
      p!.signals.late.score = 40;
      p!.signals.vision.score = null;
    }
  const players = (["TOP", "ADC"] as const).map((role) => {
    const games = Array.from({ length: 10 }, (_, i) => analyticsGame(i, role, asOf));
    for (const g of games) {
      g.frames[15].participantFrames[g.ownSlot].totalGold = 1000;
      g.slots[g.ownSlot - 1].stats!.goldEarned = 50000;
      g.slots[g.ownSlot - 1].stats!.totalDamageDealtToChampions = 80000;
    }
    return {
      id: crypto.randomUUID(),
      name: "Mẫu " + role,
      declaredRole: role,
      riotId: null,
      roles: scoutPlayer(games, demoFilter, asOf),
    };
  });
  const scouting = {
    id: crypto.randomUUID(),
    report: reportSchema.parse({
      version: scoutingVersion,
      profileVersion: "test",
      rules,
      asOf,
      filters: demoFilter,
      opponentId: lineup.opponentId,
      name: "Đối thủ DEMO",
      individualQueue: 420,
      teamQueue: 440,
      players,
      team: teamResults([], asOf),
    }),
  };
  return { lineup, scouting };
}
it("resolves top/bot by evidence then fit and priority, keeps all five roles aligned and is deterministic", () => {
  const { lineup, scouting } = fixture();
  const run = () => evaluateTactics(lineup, scouting, asOf);
  const plan = run();
  expect(plan.strategy.primary.id).toBe("R02");
  expect(plan.strategy.alternatives.map((r) => r.id)).toContain("R03");
  expect(plan.strategy.secondary.every((r) => r.group === "DRAFT_NOTE")).toBe(true);
  expect(Object.keys(plan.tasks)).toEqual(roles);
  for (const r of roles)
    expect(plan.tasks[r]).toMatchObject({ focus: "BOT", ruleId: "R02", playerId: lineup.option.starters[r] });
  expect(run()).toEqual(plan);
  scouting.report.players.reverse();
  expect(run().strategy).toEqual(plan.strategy);
  const adc = scouting.report.players.find((p) => p.declaredRole === "ADC")!.roles[0];
  adc.resourceGames = 5;
  expect(run().strategy.primary.id).toBe("R03");
  adc.resourceGames = 4;
  expect(run().strategy.alternatives.some((m) => m.id === "R02")).toBe(false);
});
it("preserves missing data, separates team from solo, and excludes incompatible sources and patches", () => {
  const { lineup, scouting } = fixture();
  for (const m of lineup.members) m.profiles = {};
  const missing = evaluateTactics(lineup, null, asOf);
  expect(missing.home.composition.stage).toBe("POTENTIAL");
  expect(missing.home.strengths).toEqual([]);
  expect(missing.home.weaknesses).toEqual([]);
  expect(missing.home.starters.TOP.profile).toBeNull();
  expect(missing.strategy.primary).toMatchObject({
    id: "BASE",
    confidence: "INSUFFICIENT",
    sample: null,
    fit: null,
  });
  expect(roles.every((r) => missing.tasks[r].condition && missing.tasks[r].fallback)).toBe(true);
  expect(evaluateTactics(lineup, scouting, asOf).opponent?.team.results.rate).toBeNull();
  const fresh = fixture();
  fresh.scouting.report.filters.source = "RIOT";
  expect(evaluateTactics(fresh.lineup, fresh.scouting, asOf)).toMatchObject({
    scoutingUse: "SOURCE_MISMATCH",
    strategy: { primary: { id: "BASE" } },
  });
  fresh.scouting.report.filters.source = "DEMO";
  fresh.scouting.report.filters.patch = "16.2";
  expect(evaluateTactics(fresh.lineup, fresh.scouting, asOf).scoutingUse).toBe("PATCH_MISMATCH");
});
it("keeps the potential composition before draft and accepts only complete confirmed assignments for the same lineup", () => {
  const { lineup, scouting } = fixture();
  const before = evaluateTactics(lineup, scouting, asOf);
  const draft = confirmedDraftSchema.parse({
    status: "CONFIRMED",
    preparationId: lineup.preparationId,
    optionId: lineup.optionId,
    draftId: crypto.randomUUID(),
    revision: 2,
    own: { TOP: 1, JUNGLE: 2, MID: 3, ADC: 4, SUPPORT: 5 },
    opponent: { TOP: 6, JUNGLE: 7, MID: 8, ADC: 9, SUPPORT: 10 },
  });
  expect(evaluateTactics(lineup, scouting, asOf, draft).home.composition).toEqual({
    stage: "CONFIRMED",
    draft,
  });
  expect(before.home.composition).toEqual({ stage: "POTENTIAL" });
  expect(() =>
    evaluateTactics({ ...lineup, option: { ...lineup.option, bench: "foreign" } }, scouting, asOf),
  ).toThrow();
  expect(editsSchema.safeParse({ roles: { TOP: "a\0b" } }).success).toBe(false);
  expect(() =>
    evaluateTactics(lineup, scouting, asOf, { ...draft, optionId: crypto.randomUUID() }),
  ).toThrow();
  expect(confirmedDraftSchema.safeParse({ ...draft, own: { ...draft.own, MID: 6 } }).success).toBe(false);
  expect(confirmedDraftSchema.safeParse({ ...draft, opponent: {}, status: "SIMULATED" }).success).toBe(false);
});

it("requires observed same-role pair evidence and keeps signature suggestions in pre-draft context", () => {
  const { lineup, scouting } = fixture();
  const pair = lineup.pairs.find(
    (p) => [p.roleA, p.roleB].includes("MID") && [p.roleA, p.roleB].includes("JUNGLE"),
  )!;
  Object.assign(pair, { predicted: 99, combined: 99, observed: null, games: 0, label: "PREDICTED" });
  expect(evaluateTactics(lineup, null, asOf).strategy.primary.id).toBe("BASE");
  Object.assign(pair, {
    observed: 88,
    observedCoverage: 0.8,
    games: 19,
    results: 19,
    label: "BLENDED",
    confidence: "MEDIUM",
  });
  expect(evaluateTactics(lineup, null, asOf).strategy.primary.id).toBe("R04");
  Object.assign(pair, { observedCoverage: 0.59 });
  expect(evaluateTactics(lineup, null, asOf).strategy.primary.id).toBe("BASE");
  const threat = scouting.report.players[0].roles[0].threats[0];
  Object.assign(threat, { oneTrick: true, scoredGames: 10, knownResults: 10, threat: 80, confidence: "LOW" });
  expect(evaluateTactics(lineup, scouting, asOf).strategy.secondary.map((s) => s.id)).toEqual(["R07"]);
  const draft = confirmedDraftSchema.parse({
    status: "CONFIRMED",
    preparationId: lineup.preparationId,
    optionId: lineup.optionId,
    draftId: crypto.randomUUID(),
    revision: 1,
    own: { TOP: 1, JUNGLE: 2, MID: 3, ADC: 4, SUPPORT: 5 },
    opponent: { TOP: 6, JUNGLE: 7, MID: 8, ADC: 9, SUPPORT: 10 },
  });
  expect(evaluateTactics(lineup, scouting, asOf, draft).strategy.secondary).toEqual([]);
  lineup.source = "RIOT";
  scouting.report.filters.source = "RIOT";
  scouting.report.version = "scouting-1.0.0";
  expect(evaluateTactics(lineup, scouting, asOf)).toMatchObject({
    scoutingUse: "LEGACY_RIOT",
    strategy: { secondary: [] },
  });
});

it("adds Fearless pool depth only for comparable documented roles and actual unlocked alternatives", () => {
  const { lineup, scouting } = fixture();
  const member = lineup.members.find((m) => m.id === lineup.option.starters.TOP)!;
  const pool = [86, 24, 19].map((id) => ({ id, name: String(id), games: 4 }));
  Object.assign(member.profiles.TOP!, { sample: 12, championPool: pool });
  const enemy = scouting.report.players
    .find((p) => p.declaredRole === "TOP")!
    .roles.find((r) => r.role === "TOP")!;
  enemy.sample = 12;
  enemy.threats = [{ ...enemy.threats[0], id: 86, games: 4 }];
  const draft = confirmedDraftSchema.parse({
    status: "CONFIRMED",
    preparationId: lineup.preparationId,
    optionId: lineup.optionId,
    draftId: crypto.randomUUID(),
    revision: 26,
    own: { TOP: 86, JUNGLE: 19, MID: 1, ADC: 22, SUPPORT: 89 },
    opponent: {},
    opponentPicks: [3, 4, 5, 6, 7],
  });
  const catalog = pool.map((c) => ({ ...c, catalogVersion: "DEMO" }));
  const run = (locks?: number[]) => evaluateTactics(lineup, scouting, asOf, draft, catalog, locks);
  expect(run([]).tasks.TOP.action).toContain("R12");
  expect(run([24]).tasks.TOP.action).not.toContain("R12");
  expect(run().tasks.TOP.action).not.toContain("R12");
  scouting.report.filters.source = "RIOT";
  expect(run([]).tasks.TOP.action).not.toContain("R12");
});
