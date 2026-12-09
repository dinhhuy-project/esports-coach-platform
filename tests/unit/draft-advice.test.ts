import { expect, it } from "vitest";
import { draftAdvice, type AdviceContext } from "@/engines/draft/advice";
import { composition, analyzeComposition } from "@/engines/draft/composition";
import { initialDraft, standardTurns } from "@/engines/draft/standard";
import { fearlessDemoChampions } from "@/config/demo-champions";
import { roles } from "@/config/player-analytics";

const catalog = fearlessDemoChampions.map(([id, name]) => ({ id, name, catalogVersion: "DEMO" }));
const context: AdviceContext = {
  source: "DEMO",
  patch: null,
  asOf: "2026-12-09T00:00:00Z",
  scoutingAt: null,
  scoutingUse: "COMPARABLE",
  focus: "BALANCED",
  starters: roles.map((role) => ({
    role,
    name: role,
    pool: role === "TOP" ? [{ id: 86, games: 8 }] : [],
    sample: 10,
  })),
  threats: [86, 19, 51].map((id) => ({
    id,
    role: "TOP",
    name: "Đối thủ",
    games: 8,
    sample: 10,
    threat: 80,
    confidence: "LOW" as const,
  })),
};
const board = { ...initialDraft(), ownSide: "BLUE" as const, catalog, series: null };
it("renormalizes ban evidence, shows home opportunity cost and filters picked, banned and Fearless locks", () => {
  const result = draftAdvice(board, context);
  const garen = result.bans.find((c) => c.id === 86)!;
  expect(garen).toMatchObject({ score: 64, coverage: 65, cost: 16 });
  expect(result.bans[0].id).toBe(19);
  expect(garen.parts.find((p) => p.label === "Kèo đối đầu")?.value).toBeNull();
  const ids = [2, 3, 4, 5, 6, 7, 86, 19, 51, 8, 9, 10];
  const later = {
    ...board,
    ownSide: "RED" as const,
    actions: ids.map((championId, i) => ({ ...standardTurns[i], championId })),
    series: { locks: [{ championId: 1 }], invalidated: null },
  };
  expect(draftAdvice(later, context).bans).toEqual([]);
  expect(
    draftAdvice({ ...board, series: { locks: [{ championId: 86 }], invalidated: null } }, context).bans.map(
      (r) => r.id,
    ),
  ).not.toContain(86);
  expect(draftAdvice(board, { ...context, threats: [] }).bans).toEqual([]);
});
it("finds openings across feasible flex assignments and respects explicit role swaps, unknown tags and revisions", () => {
  const ids = [2, 4, 5, 6, 7, 8, 1, 11, 13]; // blue Annie, red Yi/Ryze; next pick blue
  const state = { ...board, actions: ids.map((championId, i) => ({ ...standardTurns[i], championId })) };
  const pairs = (s: typeof state) => draftAdvice(s, context).picks.map((p) => p.id + "-" + p.role);
  expect(pairs(state)).toEqual(expect.arrayContaining(["103-MID", "40-SUPPORT"]));
  expect(pairs({ ...state, assignments: { BLUE: { MID: 1 }, RED: {} } })).not.toContain("103-MID");
  expect(pairs({ ...state, assignments: { BLUE: { SUPPORT: 1 }, RED: {} } })).not.toContain("40-SUPPORT");
  expect(pairs(state).some((s) => s.startsWith("1-") || s.startsWith("2-") || s.startsWith("12-"))).toBe(
    false,
  );
  expect(
    draftAdvice(
      { ...state, series: { locks: [{ championId: 103 }], invalidated: null } },
      context,
    ).picks.some((r) => r.id === 103),
  ).toBe(false);
  expect(
    draftAdvice({ ...state, series: { locks: [], invalidated: { changedGame: 1 } } }, context).picks,
  ).toEqual([]);
  const partial = composition([1, 12], { MID: 1 }, catalog);
  expect(partial).toMatchObject({ known: 1, unknown: [12], assigned: ["MID"] });
  expect(
    composition([1], {}, [{ ...catalog[0], id: 1, catalogVersion: "17.1.1" }]).traits.frontline,
  ).toBeNull();
  expect(analyzeComposition(partial, partial).notes).toEqual([]);
  const full = composition([1, 22, 103, 51, 40], {}, catalog),
    dive = composition([254, 89], {}, catalog);
  expect(analyzeComposition(full, dive).notes.map((n) => n.id)).toEqual(["R08", "R10"]);
});

it("uses observed role evidence for an untagged champion without assigning missing tag scores", () => {
  const ctx = {
    ...context,
    starters: context.starters.map((s) => ({
      ...s,
      pool: s.role === "SUPPORT" ? [{ id: 12, games: 6 }] : [],
    })),
  };
  const actions = [2, 4, 5, 6, 7, 8].map((championId, i) => ({ ...standardTurns[i], championId }));
  const row = draftAdvice({ ...board, actions }, ctx).picks.find((r) => r.id === 12)!;
  expect(row).toMatchObject({ role: "SUPPORT", coverage: 35, score: 60 });
  expect(row.parts.filter((p) => p.value !== null).map((p) => p.label)).toEqual(["Kinh nghiệm"]);
  const magic = composition([1, 89, 103, 40, 3], {}, catalog);
  expect(analyzeComposition(magic, magic).notes.map((n) => n.id)).toContain("R09");
  const partial = composition([1, 89, 103, 40, 12], {}, catalog);
  expect(analyzeComposition(partial, magic).notes.map((n) => n.id)).not.toContain("R09");
});
