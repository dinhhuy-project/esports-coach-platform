import { expect, it } from "vitest";
import { selectDraftCatalog } from "@/engines/draft/catalog";
import {
  initialDraft,
  reduceDraft,
  restoreDraft,
  standardTurns,
  type DraftState,
  type Command,
} from "@/engines/draft/standard";
import { roles } from "@/config/player-analytics";
const catalog = new Set(Array.from({ length: 20 }, (_, i) => 1 + i));
const step = (s: DraftState, c: Command) => reduceDraft(s, c, "RED", catalog);
const expected = "BB BR BB BR BB BR PB PR PR PB PB PR BR BB BR BB PR PB PB PR".split(" ");
function complete() {
  let s = initialDraft();
  for (const [i, t] of expected.entries()) {
    const action = {
      kind: t[0] === "B" ? ("BAN" as const) : ("PICK" as const),
      side: t[1] === "B" ? ("BLUE" as const) : ("RED" as const),
      championId: i + 1,
    };
    expect(standardTurns[i]).toEqual({ kind: action.kind, side: action.side });
    s = step(s, { type: "PLAY", action });
  }
  return s;
}
it("validates the entire versioned 10-ban, 10-pick sequence and rejects every wrong turn", () => {
  const full = complete();
  for (const [i, action] of full.actions.entries()) {
    const prior = { ...initialDraft(), actions: full.actions.slice(0, i) };
    for (const invalid of [
      { ...action, kind: action.kind === "BAN" ? ("PICK" as const) : ("BAN" as const) },
      { ...action, side: action.side === "BLUE" ? ("RED" as const) : ("BLUE" as const) },
      { ...action, championId: 99 },
    ])
      expect(() => step(prior, { type: "PLAY", action: invalid })).toThrow();
    for (const used of prior.actions)
      expect(() =>
        step(prior, { type: "PLAY", action: { ...action, championId: used.championId } }),
      ).toThrow();
  }
  expect(() => step(full, { type: "PLAY", action: full.actions[0] })).toThrow();
  expect(restoreDraft(full.actions, full.assignments, catalog)).toEqual(full);
});
it("assigns and swaps by role independently of turn order and permits unknown enemy roles", () => {
  let s = complete();
  expect(() => step(s, { type: "CONFIRM" })).toThrow();
  for (const [i, role] of roles.entries())
    s = step(s, { type: "ASSIGN", side: "RED", role, championId: [20, 17, 12, 9, 8][i] });
  s = step(s, { type: "ASSIGN", side: "RED", role: "TOP", championId: 8 });
  expect(s.assignments.RED).toMatchObject({ TOP: 8, SUPPORT: 20 });
  expect(step(s, { type: "CONFIRM" }).assignments.BLUE).toEqual({});
  for (const id of [1, 7, 99])
    expect(() => step(s, { type: "ASSIGN", side: "RED", role: "MID", championId: id })).toThrow();
  expect(() => restoreDraft(s.actions, { BLUE: { TOP: 8 }, RED: {} }, catalog)).toThrow();
});
it("undo removes just the last action and its assignment, reset clears the board and clone is independent", () => {
  const s = step(complete(), { type: "ASSIGN", side: "RED", role: "TOP", championId: 20 });
  const clone = step(s, { type: "CLONE" });
  const undo = step(clone, { type: "UNDO" });
  expect(undo.assignments.RED).toEqual({});
  expect(step(undo, { type: "PLAY", action: s.actions[19] }).actions).toEqual(s.actions);
  expect(step(clone, { type: "RESET" })).toEqual(initialDraft());
  expect(s.assignments.RED.TOP).toBe(20);
  expect(() => step(initialDraft(), { type: "UNDO" })).toThrow();
});

it("pins the latest numeric Riot release and keeps the DEMO catalog available with existing Riot metadata", () => {
  const rows = [
    [86, "16.9.1"],
    [19, "DEMO"],
    [999, "16.10.1"],
    [1000, "unavailable"],
  ].map(([id, v]) => ({
    id: Number(id),
    name: "Champion " + id,
    slug: "C" + id,
    catalogVersion: String(v),
  }));
  expect(selectDraftCatalog(rows, "RIOT").map((c) => c.id)).toEqual([999]);
  expect(selectDraftCatalog(rows, "DEMO").map((c) => c.id)).toEqual([86, 19]);
  expect(selectDraftCatalog(rows.slice(1, 2), "RIOT")).toEqual([]);
});
