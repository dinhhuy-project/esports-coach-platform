import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import {
  actionSchema,
  assignmentsSchema,
  catalogSchema,
  restoreDraft,
  standardVersion,
} from "@/engines/draft/standard";
import { bestOfSchema, fearlessContext, fearlessVersion, historySchema } from "@/engines/draft/fearless";
import { changedHistory } from "@/modules/series/service";
type Tx = Prisma.TransactionClient;
export const missing = () => new ApiError(404, "NOT_FOUND", "Không tìm thấy hồ sơ hoặc bản draft.");
export const include = {
  history: { select: { games: true } },
  series: { select: { bestOf: true } },
  actions: { orderBy: { sequence: "asc" } },
} as const;
type Stored = Prisma.DraftPlanGetPayload<{ include: typeof include }>;
export function decode(row: Stored, invalidated: Awaited<ReturnType<typeof changedHistory>> = null) {
  const series =
    row.series && row.history && row.seriesId && row.gameNumber && row.historyRevision !== null
      ? {
          id: row.seriesId,
          bestOf: bestOfSchema.parse(row.series.bestOf),
          gameNumber: row.gameNumber,
          historyRevision: row.historyRevision,
          invalidated,
          ...fearlessContext(
            bestOfSchema.parse(row.series.bestOf),
            row.gameNumber,
            historySchema.parse(row.history.games),
          ),
        }
      : null;
  if (
    row.ruleset !== (series ? fearlessVersion : standardVersion) ||
    row.actions.some((a, i) => a.sequence !== i + 1)
  )
    throw new ApiError(409, "INVALID_DRAFT", "Phiên bản luật hoặc lịch sử lượt không hợp lệ.");
  const catalog = catalogSchema.parse(row.catalog);
  const actions = row.actions.map(({ kind, side, championId }) =>
    actionSchema.parse({ kind, side, championId }),
  );
  const excluded = new Set(series?.locks.map((l) => l.championId));
  const state = restoreDraft(
    actions,
    assignmentsSchema.parse(row.assignments),
    new Set(catalog.map((c) => c.id).filter((id) => !excluded.has(id))),
  );
  return {
    id: row.id,
    preparationId: row.preparationId,
    optionId: row.optionId,
    ruleset: row.ruleset,
    series,
    gameNumber: row.gameNumber,
    ownSide: row.ownSide,
    revision: row.revision,
    tacticalRevision: row.tacticalRevision,
    catalog,
    ...state,
  };
}
export type DraftView = ReturnType<typeof decode>;

export async function findDraft(tx: Tx, ownerId: string, id: string, preparationId?: string) {
  const row = await tx.draftPlan.findFirst({ where: { id, ownerId, preparationId }, include });
  if (!row) throw missing();
  return decode(
    row,
    row.seriesId && row.gameNumber && row.historyRevision !== null
      ? await changedHistory(tx, row.seriesId, row.gameNumber, row.historyRevision)
      : null,
  );
}
