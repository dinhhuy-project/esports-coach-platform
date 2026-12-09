import "server-only";
import type { DraftPlan, Prisma, PrismaClient } from "@/generated/prisma/client";
import { confirmationSchema } from "@/engines/lineup/types";
import { confirmedDraftSchema } from "@/engines/tactics/types";
import { roles } from "@/config/player-analytics";
import {
  actionSchema,
  assignmentsSchema,
  catalogSchema,
  DraftRuleError,
  initialDraft,
  otherSide,
  picked,
  reduceDraft,
  restoreDraft,
  standardVersion,
  type DraftSide,
} from "@/engines/draft/standard";
import { selectDraftCatalog } from "@/engines/draft/catalog";
import { bestOfSchema, fearlessContext, fearlessVersion, historySchema } from "@/engines/draft/fearless";
import { changedHistory, draftSeries, lockSeries } from "@/modules/series/service";
import type { SeriesContext } from "@/modules/series/contracts";
import { ApiError } from "@/lib/api";
import { appendTacticalRevision } from "@/modules/tactics/service";
import type { ChangeDraft } from "./contracts";

type Tx = Prisma.TransactionClient;
const missing = () => new ApiError(404, "NOT_FOUND", "Không tìm thấy hồ sơ hoặc bản draft.");
const include = {
  history: { select: { games: true } },
  series: { select: { bestOf: true } },
  actions: { orderBy: { sequence: "asc" } },
} as const;
type Stored = Prisma.DraftPlanGetPayload<{ include: typeof include }>;
function decode(row: Stored, invalidated: Awaited<ReturnType<typeof changedHistory>> = null) {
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
    ownSide: row.ownSide,
    revision: row.revision,
    tacticalRevision: row.tacticalRevision,
    catalog,
    ...state,
  };
}
export type DraftView = ReturnType<typeof decode>;

async function findDraft(tx: Tx, ownerId: string, id: string, preparationId?: string) {
  const row = await tx.draftPlan.findFirst({ where: { id, ownerId, preparationId }, include });
  if (!row) throw missing();
  return decode(
    row,
    row.seriesId && row.gameNumber && row.historyRevision !== null
      ? await changedHistory(tx, row.seriesId, row.gameNumber, row.historyRevision)
      : null,
  );
}
async function catalogFor(tx: Tx, source: "DEMO" | "RIOT") {
  const rows = await tx.champion.findMany({
    select: { id: true, name: true, slug: true, catalogVersion: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const catalog = selectDraftCatalog(rows, source);
  if (catalog.length < 20)
    throw new ApiError(
      409,
      "CATALOG_INCOMPLETE",
      source === "DEMO"
        ? "Danh mục DEMO chưa đủ 20 tướng. Nạp lại seed đội hình DEMO hoặc cập nhật Data Dragon."
        : "Cần ít nhất 20 tướng trong danh mục. Hãy cập nhật danh mục tại Đồng bộ.",
    );
  return catalogSchema.parse(catalog);
}

export class DraftService {
  constructor(private db: PrismaClient) {}
  async workspace(ownerId: string, preparationId: string, draftId?: string) {
    return this.db.$transaction(
      async (tx) => {
        const prep = await tx.matchupPreparation.findFirst({
          where: { id: preparationId, ownerId },
          select: {
            teamId: true,
            confirmation: true,
            selectedId: true,
            series: { select: { id: true, bestOf: true, createdAt: true }, orderBy: { createdAt: "desc" } },
            drafts: {
              where: { ownerId },
              select: { id: true, ownSide: true, createdAt: true, seriesId: true, gameNumber: true },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            },
          },
        });
        if (!prep) throw missing();
        const lineup = prep.confirmation ? confirmationSchema.parse(prep.confirmation) : null;
        return {
          teamId: prep.teamId,
          series: prep.series.map((s) => ({ id: s.id, bestOf: s.bestOf })),
          source: lineup?.source,
          starters: lineup
            ? roles.map((role) => {
                const id = lineup.option.starters[role];
                return { role, id, name: lineup.members.find((m) => m.id === id)!.name };
              })
            : [],
          drafts: prep.drafts.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })),
          draft: draftId ? await findDraft(tx, ownerId, draftId, preparationId) : null,
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
  read(ownerId: string, id: string) {
    return this.db.$transaction((tx) => findDraft(tx, ownerId, id), { isolationLevel: "RepeatableRead" });
  }
  create(ownerId: string, preparationId: string, ownSide: DraftSide, ctx?: SeriesContext) {
    return this.db.$transaction(async (tx) => {
      const prep = await tx.matchupPreparation.findFirst({
        where: { id: preparationId, ownerId },
        select: { selectedId: true, confirmation: true },
      });
      if (!prep) throw missing();
      if (!prep.selectedId || !prep.confirmation)
        throw new ApiError(409, "LINEUP_REQUIRED", "Cần chốt đội hình trước khi mở draft.");
      const lineup = confirmationSchema.parse(prep.confirmation);
      if (lineup.optionId !== prep.selectedId || lineup.preparationId !== preparationId)
        throw new ApiError(409, "INVALID_LINEUP", "Bản xác nhận không khớp hồ sơ.");
      const series = ctx ? await draftSeries(tx, ownerId, preparationId, ctx) : null;
      const catalog = series?.catalog ?? (await catalogFor(tx, lineup.source));
      return decode(
        await tx.draftPlan.create({
          data: {
            ownerId,
            preparationId,
            optionId: prep.selectedId,
            ownSide,
            ruleset: series ? fearlessVersion : standardVersion,
            seriesId: series?.id,
            gameNumber: ctx?.gameNumber,
            historyRevision: series?.revision,
            catalog,
            assignments: initialDraft().assignments,
          },
          include,
        }),
      );
    });
  }
  change(ownerId: string, id: string, { expectedRevision, command }: ChangeDraft) {
    return this.db.$transaction(
      async (tx) => {
        const link = await tx.draftPlan.findFirst({ where: { id, ownerId }, select: { seriesId: true } });
        if (!link) throw missing();
        if (link.seriesId) await lockSeries(tx, ownerId, link.seriesId);
        const locked = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM draft_plans WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
        if (!locked.length) throw missing();
        const current = await findDraft(tx, ownerId, id);
        if (current.revision !== expectedRevision)
          throw new ApiError(409, "STALE_DRAFT", "Draft đã thay đổi. Hãy tải lại bản mới nhất.");
        if (current.series?.invalidated)
          throw new ApiError(
            409,
            "INVALIDATED_DRAFT",
            "Lịch sử ván trước đã đổi. Mở kịch bản mới từ series.",
          );
        if (command.type !== "CLONE" && current.tacticalRevision !== null)
          throw new ApiError(409, "DRAFT_CONFIRMED", "Bản đã chốt. Hãy nhân bản để chỉnh sửa.");
        if (command.type === "CONFIRM" && current.series?.missingGames.length)
          throw new ApiError(409, "HISTORY_REQUIRED", "Cần xác nhận đầy đủ các ván trước khi chốt Fearless.");
        const locks = new Set(current.series?.locks.map((l) => l.championId));
        if (command.type === "PLAY" && locks.has(command.action.championId))
          throw new ApiError(409, "FEARLESS_LOCK", "Tướng đã chơi ở ván trước của series.");
        let next;
        try {
          next = reduceDraft(current, command, current.ownSide, new Set(current.catalog.map((c) => c.id)));
        } catch (error) {
          if (error instanceof DraftRuleError) throw new ApiError(409, "ILLEGAL_DRAFT", error.message);
          throw error;
        }
        if (command.type === "CLONE") {
          return decode(
            await tx.draftPlan.create({
              data: {
                ownerId,
                preparationId: current.preparationId,
                optionId: current.optionId,
                ownSide: current.ownSide,
                ruleset: current.ruleset,
                seriesId: current.series?.id,
                gameNumber: current.series?.gameNumber,
                historyRevision: current.series?.historyRevision,
                catalog: current.catalog,
                assignments: next.assignments,
                actions: { create: next.actions.map((action, i) => ({ ...action, sequence: i + 1 })) },
              },
              include,
            }),
          );
        }
        if (command.type === "PLAY")
          await tx.draftAction.create({
            data: { draftId: id, sequence: next.actions.length, ...command.action },
          });
        if (command.type === "UNDO")
          await tx.draftAction.delete({
            where: { draftId_sequence: { draftId: id, sequence: current.actions.length } },
          });
        if (command.type === "RESET") await tx.draftAction.deleteMany({ where: { draftId: id } });
        let tacticalRevision: DraftPlan["tacticalRevision"] = null;
        if (command.type === "CONFIRM") {
          const preparationId = current.preparationId;
          await tx.$queryRaw`SELECT id FROM matchup_preparations WHERE id=${preparationId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
          const prior = await tx.tacticalRevision.findFirst({
            where: { ownerId, preparationId },
            orderBy: { revision: "desc" },
          });
          const enemy = otherSide(current.ownSide);
          const draft = confirmedDraftSchema.parse({
            status: "CONFIRMED",
            preparationId,
            optionId: current.optionId,
            draftId: id,
            revision: expectedRevision + 1,
            own: next.assignments[current.ownSide],
            opponent: next.assignments[enemy],
            opponentPicks: picked(next.actions, enemy),
          });
          tacticalRevision = (await appendTacticalRevision(tx, ownerId, preparationId, prior, draft))
            .revision;
        }
        return decode(
          await tx.draftPlan.update({
            where: { id },
            data: { assignments: next.assignments, revision: { increment: 1 }, tacticalRevision },
            include,
          }),
        );
      },
      { isolationLevel: "ReadCommitted", timeout: 30000 },
    );
  }
}
