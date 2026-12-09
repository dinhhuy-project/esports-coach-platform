import "server-only";
import type { Prisma, PrismaClient, TacticalRevision } from "@/generated/prisma/client";
import { staleComposition } from "@/modules/series/service";
import { historySchema, fearlessContext, bestOfSchema } from "@/engines/draft/fearless";
import { catalogSchema } from "@/engines/draft/standard";
import { finalSheet } from "./final-sheet";
import { ApiError } from "@/lib/api";
import { confirmationSchema } from "@/engines/lineup/types";
import { reportSchema } from "@/engines/scouting/report";
import { annotateComposition, evaluateTactics } from "@/engines/tactics/evaluate";
import { editsSchema, planSchema, type ConfirmedDraft } from "@/engines/tactics/types";
import type { z } from "zod";
import type { changeInput } from "./contracts";

const missing = () => new ApiError(404, "NOT_FOUND", "Không tìm thấy hồ sơ hoặc phiên bản chiến thuật.");
const stale = () => new ApiError(409, "STALE_TACTICS", "Kế hoạch đã thay đổi. Hãy mở phiên bản mới nhất.");
function view(row: TacticalRevision) {
  const generated = planSchema.parse(row.generated);
  if (generated.preparationId !== row.preparationId || generated.optionId !== row.optionId)
    throw new ApiError(409, "INVALID_TACTICS", "Bằng chứng chiến thuật không khớp hồ sơ.");
  return {
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    finalized: row.finalized,
    generated,
    edits: editsSchema.parse(row.edits),
  };
}
export type TacticalView = ReturnType<typeof view>;

export async function appendTacticalRevision(
  tx: Prisma.TransactionClient,
  ownerId: string,
  preparationId: string,
  current: TacticalRevision | null,
  draft: ConfirmedDraft | null,
) {
  const prep = await tx.matchupPreparation.findFirstOrThrow({
    where: { id: preparationId, ownerId },
    select: {
      teamId: true,
      opponentId: true,
      confirmation: true,
      selectedId: true,
      scouting: { select: { id: true, evidence: true } },
    },
  });
  if (!prep.confirmation || !prep.selectedId)
    throw new ApiError(409, "LINEUP_REQUIRED", "Cần chốt đội hình trước khi lập chiến thuật.");
  const lineup = confirmationSchema.parse(prep.confirmation);
  if (
    lineup.optionId !== prep.selectedId ||
    lineup.preparationId !== preparationId ||
    lineup.teamId !== prep.teamId ||
    lineup.opponentId !== prep.opponentId
  )
    throw new ApiError(409, "INVALID_CONFIRMATION", "Bản chốt đội hình không khớp hồ sơ.");
  const report = prep.scouting && {
    id: prep.scouting.id,
    report: reportSchema.parse(prep.scouting.evidence),
  };
  const prior = current && view(current).generated.home.composition;
  const reusable =
    prior?.stage === "CONFIRMED" &&
    !draft &&
    !(await staleComposition(tx, ownerId, preparationId, prior.draft.draftId));
  const composition = draft ?? (reusable ? prior.draft : null);
  const board =
    composition &&
    (await tx.draftPlan.findFirst({
      where: { id: composition.draftId, ownerId, preparationId, optionId: prep.selectedId },
      select: {
        catalog: true,
        gameNumber: true,
        series: { select: { bestOf: true } },
        history: { select: { games: true } },
      },
    }));
  const generated = evaluateTactics(
    lineup,
    report,
    new Date().toISOString(),
    composition,
    board ? catalogSchema.parse(board.catalog) : [],
    board?.series && board.history && board.gameNumber
      ? fearlessContext(
          bestOfSchema.parse(board.series.bestOf),
          board.gameNumber,
          historySchema.parse(board.history.games),
        ).locks.map((l) => l.championId)
      : undefined,
  );
  return view(
    await tx.tacticalRevision.create({
      data: {
        preparationId,
        ownerId,
        optionId: prep.selectedId,
        revision: (current?.revision ?? 0) + 1,
        generated,
        edits: { roles: {} },
      },
    }),
  );
}

export class TacticalService {
  constructor(private db: PrismaClient) {}
  async read(ownerId: string, preparationId: string, revision?: number) {
    const prep = await this.db.matchupPreparation.findFirst({
      where: { id: preparationId, ownerId },
      select: {
        teamId: true,
        selectedId: true,
        scoutingId: true,
        tactics: {
          where: { ownerId, ...(revision !== undefined && { revision }) },
          orderBy: { revision: "desc" },
          take: 1,
        },
      },
    });
    if (!prep || (revision !== undefined && !prep.tactics.length)) throw missing();
    const plan = prep.tactics[0] ? view(prep.tactics[0]) : null;
    const composition = plan?.generated.home.composition;
    const invalidated =
      composition?.stage === "CONFIRMED"
        ? await staleComposition(this.db, ownerId, preparationId, composition.draft.draftId)
        : null;
    const latestFinal = await this.db.tacticalRevision.findFirst({
      where: {
        ownerId,
        preparationId,
        finalized: true,
        generated: { path: ["finalSheet", "version"], equals: "preparation-1.0.0" },
      },
      orderBy: { revision: "desc" },
      select: { revision: true },
    });
    return {
      latestFinalRevision: latestFinal?.revision ?? null,
      teamId: prep.teamId,
      selectedId: prep.selectedId,
      scoutingId: prep.scoutingId,
      plan,
      invalidated,
    };
  }
  private write(
    ownerId: string,
    preparationId: string,
    expected: number,
    action: (tx: Prisma.TransactionClient, current: TacticalRevision | null) => Promise<TacticalView>,
  ) {
    return this.db.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM matchup_preparations
        WHERE id=${preparationId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
        if (!locked.length) throw missing();
        const current = await tx.tacticalRevision.findFirst({
          where: { preparationId, ownerId },
          orderBy: { revision: "desc" },
        });
        if ((current?.revision ?? 0) !== expected) throw stale();
        return action(tx, current);
      },
      { isolationLevel: "ReadCommitted", timeout: 30000 },
    );
  }
  generate(ownerId: string, preparationId: string, expected: number, draft: ConfirmedDraft | null = null) {
    return this.write(ownerId, preparationId, expected, async (tx, current) => {
      return appendTacticalRevision(tx, ownerId, preparationId, current, draft);
    });
  }
  change(ownerId: string, preparationId: string, input: z.infer<typeof changeInput>) {
    return this.write(ownerId, preparationId, input.expectedRevision, async (tx, current) => {
      if (!current || current.finalized)
        throw new ApiError(409, "TACTICS_NOT_EDITABLE", "Hãy tạo một bản chiến thuật mới để chỉnh sửa.");
      const prior = view(current);
      const c = prior.generated.home.composition;
      if (c.stage === "CONFIRMED" && (await staleComposition(tx, ownerId, preparationId, c.draft.draftId)))
        throw new ApiError(409, "INVALIDATED_DRAFT", "Draft nguồn đã mất hiệu lực. Hãy sinh kế hoạch mới.");
      let generated = prior.generated;
      if (input.action === "FINALIZE" && c.stage === "CONFIRMED") {
        const sheet = await finalSheet(tx, ownerId, c.draft);
        if (!generated.analysis)
          generated = annotateComposition(
            generated,
            c.draft,
            sheet.turns.map((t) => ({ id: t.championId, name: t.name, catalogVersion: t.catalogVersion })),
          );
        generated = { ...generated, finalSheet: sheet };
      }
      return view(
        await tx.tacticalRevision.create({
          data: {
            preparationId,
            ownerId,
            optionId: current.optionId,
            revision: current.revision + 1,
            generated,
            edits: input.action === "EDIT" ? editsSchema.parse(input.edits) : prior.edits,
            finalized: input.action === "FINALIZE",
          },
        }),
      );
    });
  }
}
