import { expect, it } from "vitest";
import { fearlessContext, recordActual, type ActualPicks } from "@/engines/draft/fearless";
const ids = Array.from({ length: 65 }, (_, i) => i + 1),
  catalog = new Set(ids);
const picks = (n: number): ActualPicks => ({
  ownSide: n % 2 ? "RED" : "BLUE",
  blue: ids.slice(n * 10, n * 10 + 5),
  red: ids.slice(n * 10 + 5, n * 10 + 10),
});
it("derives cross-side locks strictly from earlier actual games for BO1, BO3 and BO5", () => {
  let history: ActualPicks[] = [];
  for (let n = 1; n <= 5; n++) {
    const ctx = fearlessContext(5, n, history);
    expect(ctx.locks.map((l) => l.championId)).toEqual(ids.slice(0, (n - 1) * 10));
    expect(ctx.missingGames).toEqual([]);
    history = recordActual(5, history, n, picks(n - 1), false, catalog);
  }
  expect(fearlessContext(3, 2, history.slice(0, 3)).locks.at(-1)).toEqual({
    game: 1,
    side: "RED",
    championId: 10,
  });
  expect(fearlessContext(1, 1, history.slice(0, 1)).locks).toEqual([]);
  for (const n of [0, 2, 4.5, 6]) expect(() => fearlessContext(1, n, [])).toThrow();
  expect(fearlessContext(5, 4, [picks(0)]).missingGames).toEqual([2, 3]);
});
it("requires contiguous explicit actuals, rejects illegal IDs and preserves old snapshots on correction", () => {
  const first = recordActual(3, [], 1, picks(0), false, catalog),
    both = recordActual(3, first, 2, picks(1), false, catalog);
  for (const p of [
    { ...picks(1), blue: [1, 12, 13, 14, 15] },
    { ...picks(1), red: [16, 16, 18, 19, 20] },
    { ...picks(1), red: [16, 17, 18, 19, 90] },
  ])
    expect(() => recordActual(3, first, 2, p, false, catalog)).toThrow();
  expect(() => recordActual(3, [], 2, picks(0), false, catalog)).toThrow();
  expect(() => recordActual(3, both, 1, picks(2), false, catalog)).toThrow();
  expect(recordActual(3, both, 1, { ...picks(0), blue: [5, 4, 3, 2, 1] }, true, catalog)).toBe(both);
  expect(recordActual(3, both, 1, picks(2), true, catalog)).toEqual([picks(2)]);
  expect(both).toHaveLength(2);
});
