import { tournamentContext } from "@/modules/tournaments/contracts";
import "server-only";
import type { DraftPlan, Prisma, PrismaClient } from "@/generated/prisma/client";
import { confirmationSchema } from "@/engines/lineup/types";
import { confirmedDraftSchema } from "@/engines/tactics/types";
import { roles } from "@/config/player-analytics";
import {
  catalogSchema,
  DraftRuleError,
  initialDraft,
  otherSide,
  picked,
  reduceDraft,
  standardVersion,
  type DraftSide,
} from "@/engines/draft/standard";
import { selectDraftCatalog } from "@/engines/draft/catalog";
import { fearlessVersion } from "@/engines/draft/fearless";
import { draftSeries, lockSeries } from "@/modules/series/service";
import type { SeriesContext } from "@/modules/series/contracts";
import { evaluateTactics } from "@/engines/tactics/evaluate";
import { reportSchema } from "@/engines/scouting/report";
import { adviceContext } from "@/engines/draft/advice";
import { ApiError } from "@/lib/api";
import { appendTacticalRevision } from "@/modules/tactics/service";
import { findDraft, include, decode, missing } from "./stored";
export type { DraftView } from "./stored";
import type { ChangeDraft } from "./contracts";

type Tx = Prisma.TransactionClient;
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
            tournamentContext: true,
            confirmation: true,
            selectedId: true,
            scouting: { select: { id: true, evidence: true } },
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
          tournament: prep.tournamentContext ? tournamentContext.parse(prep.tournamentContext) : null,
          advice:
            draftId && lineup
              ? adviceContext(
                  evaluateTactics(
                    lineup,
                    prep.scouting && {
                      id: prep.scouting.id,
                      report: reportSchema.parse(prep.scouting.evidence),
                    },
                    new Date().toISOString(),
                  ),
                )
              : null,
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
  create(ownerId: string, preparationId: string, ownSide: DraftSide, ctx?: SeriesContext, gameNumber?: number) {
    return this.db.$transaction(async (tx) => {
      const prep = await tx.matchupPreparation.findFirst({
        where: { id: preparationId, ownerId },
        select: { selectedId: true, confirmation: true, tournamentContext: true },
      });
      if (!prep) throw missing();
      if (!prep.selectedId || !prep.confirmation)
        throw new ApiError(409, "LINEUP_REQUIRED", "Cần chốt đội hình trước khi mở draft.");
      const lineup = confirmationSchema.parse(prep.confirmation);
      if (lineup.optionId !== prep.selectedId || lineup.preparationId !== preparationId)
        throw new ApiError(409, "INVALID_LINEUP", "Bản xác nhận không khớp hồ sơ.");
      if (!prep.tournamentContext) throw new ApiError(409,"LEGACY_PREPARATION","Tạo hồ sơ mới từ giải để tiếp tục.");
      const rules = tournamentContext.parse(prep.tournamentContext).rules;
      if (rules && ((rules.draftMode === "FEARLESS") !== Boolean(ctx)))
        throw new ApiError(409, "TOURNAMENT_DRAFT_RULE", "Kiểu draft phải theo quy tắc giải.");
      const game = ctx?.gameNumber ?? gameNumber ?? 1;
      if (rules && game > rules.bestOf) throw new ApiError(409, "TOURNAMENT_GAME", "Ván đấu vượt BO của giải.");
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
            gameNumber: ctx?.gameNumber ?? (rules ? game : undefined),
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
                gameNumber: current.series?.gameNumber ?? current.gameNumber,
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
