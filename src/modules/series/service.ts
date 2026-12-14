import { tournamentContext } from "@/modules/tournaments/contracts";
import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { catalogSchema, DraftRuleError } from "@/engines/draft/standard";
import { selectDraftCatalog } from "@/engines/draft/catalog";
import {
  bestOfSchema,
  checkGame,
  historySchema,
  recordActual,
  fearlessVersion,
  type BestOf,
} from "@/engines/draft/fearless";
import { confirmationSchema } from "@/engines/lineup/types";
import { ApiError } from "@/lib/api";
import type { ActualInput, SeriesContext } from "./contracts";
type Tx = Prisma.TransactionClient;
const missing = () => new ApiError(404, "SERIES_NOT_FOUND", "Không tìm thấy series hoặc phiên bản lịch sử.");
export async function lockSeries(tx: Tx, ownerId: string, id: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM match_series WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
  if (!rows.length) throw missing();
}
export function seriesRule<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof DraftRuleError) throw new ApiError(409, "SERIES_RULE", e.message);
    throw e;
  }
}
export async function loadSeries(
  tx: Tx,
  ownerId: string,
  id: string,
  preparationId?: string,
  revision?: number,
) {
  const row = await tx.matchSeries.findFirst({
    where: { id, ownerId, preparationId },
    include: {
      preparation: { select: { confirmation: true } },
      histories: { where: { revision }, orderBy: { revision: "desc" }, take: 1 },
    },
  });
  const h = row?.histories[0];
  if (!row || !h) throw missing();
  const games = historySchema.parse(h.games),
    bestOf = bestOfSchema.parse(row.bestOf);
  if (
    row.ruleset !== fearlessVersion ||
    games.length > bestOf ||
    h.changedGame !== games.length ||
    (revision === undefined && row.revision !== h.revision)
  )
    throw new ApiError(409, "INVALID_SERIES", "Lịch sử series không hợp lệ.");
  return {
    id: row.id,
    preparationId: row.preparationId,
    revision: h.revision,
    currentRevision: row.revision,
    bestOf,
    games,
    source: confirmationSchema.parse(row.preparation.confirmation).source,
    catalog: catalogSchema.parse(row.catalog),
    recordedAt: h.createdAt.toISOString(),
  };
}
export type SeriesView = Awaited<ReturnType<typeof loadSeries>>;
export async function draftSeries(tx: Tx, ownerId: string, prep: string, ctx: SeriesContext) {
  await lockSeries(tx, ownerId, ctx.id);
  const series = await loadSeries(tx, ownerId, ctx.id, prep);
  if (series.revision !== ctx.expectedRevision)
    throw new ApiError(409, "STALE_SERIES", "Lịch sử đã thay đổi. Tải lại series.");
  seriesRule(() => checkGame(series.bestOf, ctx.gameNumber));
  return series;
}
export async function changedHistory(tx: Tx, seriesId: string, game: number, revision: number) {
  const changed = await tx.seriesHistory.findFirst({
    where: { seriesId, revision: { gt: revision }, changedGame: { lt: game } },
    orderBy: { revision: "asc" },
    select: { revision: true, changedGame: true },
  });
  return changed;
}
export async function staleComposition(tx: Tx, ownerId: string, preparationId: string, draftId: string) {
  const draft = await tx.draftPlan.findFirst({
    where: { id: draftId, ownerId, preparationId },
    select: { seriesId: true, gameNumber: true, historyRevision: true },
  });
  return draft?.seriesId && draft.gameNumber && draft.historyRevision !== null
    ? changedHistory(tx, draft.seriesId, draft.gameNumber, draft.historyRevision)
    : null;
}
export class SeriesService {
  constructor(private db: PrismaClient) {}
  read(ownerId: string, id: string, revision?: number) {
    return this.db.$transaction((tx) => loadSeries(tx, ownerId, id, undefined, revision), {
      isolationLevel: "RepeatableRead",
    });
  }
  create(ownerId: string, preparationId: string, bestOf: BestOf) {
    return this.db.$transaction(async (tx) => {
      const prep = await tx.matchupPreparation.findFirst({
        where: { id: preparationId, ownerId },
        select: { confirmation: true, selectedId: true, tournamentContext: true },
      });
      if (!prep) throw missing();
      if (!prep.selectedId || !prep.confirmation)
        throw new ApiError(409, "LINEUP_REQUIRED", "Cần chốt đội hình trước khi tạo series.");
      if (!prep.tournamentContext) throw new ApiError(409,"LEGACY_PREPARATION","Tạo hồ sơ mới từ giải để tiếp tục.");
      const rules = tournamentContext.parse(prep.tournamentContext).rules;
      if (rules && (rules.draftMode !== "FEARLESS" || rules.bestOf !== bestOf))
        throw new ApiError(409, "TOURNAMENT_SERIES_RULE", "BO và kiểu draft phải theo quy tắc giải.");
      const lineup = confirmationSchema.parse(prep.confirmation);
      if (lineup.optionId !== prep.selectedId || lineup.preparationId !== preparationId)
        throw new ApiError(409, "INVALID_LINEUP", "Đội hình không khớp hồ sơ.");
      const rows = await tx.champion.findMany({
        select: { id: true, name: true, slug: true, catalogVersion: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
      const catalog = selectDraftCatalog(rows, lineup.source, true);
      const need = 20 + 10 * (bestOf - 1);
      if (catalog.length < need)
        throw new ApiError(
          409,
          "CATALOG_INCOMPLETE",
          "Series BO" +
            bestOf +
            " cần " +
            need +
            " tướng. Cập nhật Data Dragon hoặc nạp lại seed đội hình DEMO.",
        );
      const s = await tx.matchSeries.create({
        data: {
          ownerId,
          preparationId,
          bestOf,
          catalog,
          ruleset: fearlessVersion,
          histories: { create: { revision: 0, changedGame: 0, games: [] } },
        },
      });
      return loadSeries(tx, ownerId, s.id);
    });
  }
  record(ownerId: string, id: string, game: number, input: ActualInput) {
    return this.db.$transaction(
      async (tx) => {
        await lockSeries(tx, ownerId, id);
        const series = await loadSeries(tx, ownerId, id);
        if (input.expectedRevision !== series.revision)
          throw new ApiError(409, "STALE_SERIES", "Lịch sử đã thay đổi. Tải lại series.");
        if (input.confirmedActual !== true)
          throw new ApiError(422, "ACTUAL_REQUIRED", "HLV cần xác nhận đây là tướng thực tế.");
        const games = seriesRule(() =>
          recordActual(
            series.bestOf,
            series.games,
            game,
            input.picks,
            input.operation === "CORRECT",
            new Set(series.catalog.map((c) => c.id)),
          ),
        );
        if (games === series.games) return series;
        await tx.$queryRaw`SELECT id FROM matchup_preparations WHERE id=${series.preparationId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
        await tx.seriesHistory.create({
          data: { seriesId: id, revision: series.revision + 1, changedGame: game, games },
        });
        await tx.matchSeries.update({ where: { id }, data: { revision: { increment: 1 } } });
        return loadSeries(tx, ownerId, id);
      },
      { isolationLevel: "ReadCommitted" },
    );
  }
}
