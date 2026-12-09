import { z } from "zod";
import { DraftRuleError, sideSchema } from "./standard";

export const fearlessVersion = "hard-fearless-1.0.0";
export const bestOfSchema = z.union([z.literal(1), z.literal(3), z.literal(5)]);
export type BestOf = z.infer<typeof bestOfSchema>;
export const gameNumberSchema = z.number().int().min(1).max(5);
const five = z.array(z.number().int().positive().max(2147483647)).length(5);
export const actualPicksSchema = z
  .strictObject({ ownSide: sideSchema, blue: five, red: five })
  .refine((p) => new Set([...p.blue, ...p.red]).size === 10, "Cần mười tướng khác nhau.");
export type ActualPicks = z.infer<typeof actualPicksSchema>;
// Array index + 1 is the game number; a missing game can only be a suffix.
export const historySchema = z
  .array(actualPicksSchema)
  .max(5)
  .refine((games) => {
    const picks = games.flatMap((g) => [...g.blue, ...g.red]);
    return new Set(picks).size === picks.length;
  });
export function checkGame(bestOf: BestOf, game: number) {
  if (!Number.isInteger(game) || game < 1 || game > bestOf)
    throw new DraftRuleError("Số ván nằm ngoài thể thức series.");
}
export function fearlessContext(bestOf: BestOf, game: number, games: ActualPicks[]) {
  checkGame(bestOf, game);
  const previous = games.slice(0, game - 1);
  const locks = previous.flatMap((g, i) =>
    (["BLUE", "RED"] as const).flatMap((side) =>
      (side === "BLUE" ? g.blue : g.red).map((championId) => ({ championId, game: i + 1, side })),
    ),
  );
  const missingGames = Array.from({ length: game - 1 - previous.length }, (_, i) => previous.length + i + 1);
  return { locks, missingGames };
}
export function recordActual(
  bestOf: BestOf,
  games: ActualPicks[],
  game: number,
  input: ActualPicks,
  correction: boolean,
  catalog: ReadonlySet<number>,
) {
  const { locks, missingGames } = fearlessContext(bestOf, game, games);
  if (missingGames.length) throw new DraftRuleError("Cần xác nhận liên tục các ván trước.");
  if (Boolean(games[game - 1]) !== correction)
    throw new DraftRuleError("Cần chọn đúng thao tác ghi mới hoặc xác nhận hiệu chỉnh.");
  const picks = actualPicksSchema.safeParse(input);
  if (!picks.success) throw new DraftRuleError("Cần đúng năm tướng mỗi bên và mười ID phân biệt.");
  const locked = new Set(locks.map((l) => l.championId));
  if ([...input.blue, ...input.red].some((id) => !catalog.has(id) || locked.has(id)))
    throw new DraftRuleError("Có tướng ngoài danh mục hoặc đã chơi ở ván trước.");
  const canonical = {
    ownSide: input.ownSide,
    blue: [...input.blue].sort((a, b) => a - b),
    red: [...input.red].sort((a, b) => a - b),
  };
  const old = games[game - 1];
  if (
    old &&
    old.ownSide === canonical.ownSide &&
    canonical.blue.every((id) => old.blue.includes(id)) &&
    canonical.red.every((id) => old.red.includes(id))
  )
    return games;
  return [...games.slice(0, game - 1), canonical];
}
