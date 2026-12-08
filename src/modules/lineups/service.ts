import "server-only";
import { randomUUID } from "node:crypto";
import { type z } from "zod";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { roles } from "@/config/player-analytics";
import type { Objective } from "@/config/lineup";
import { generate, lockProblem } from "@/engines/lineup/generate";
import { contextSchema, optionSchema, confirmationSchema } from "@/engines/lineup/types";
import { ApiError } from "@/lib/api";
import { activeRoster, homeTeam, loadContext, savePairs } from "./evidence";
import type { Filters, generationInput, preparationInput } from "./contracts";
const missing = () => new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên trong đội của bạn.");
const conflict = () => new ApiError(409, "STALE_REVISION", "Hồ sơ đã thay đổi. Hãy tải lại trước khi tiếp tục.");
type Tx = Prisma.TransactionClient;
async function readPreparation(tx: Tx, ownerId: string, id: string) {
  const prep = await tx.matchupPreparation.findFirst({ where: { id, ownerId } });
  if (!prep) throw missing();
  return prep;
}
async function lockPreparation(tx: Tx, ownerId: string, id: string) {
  const { teamId } = await readPreparation(tx, ownerId, id);
  // All roster mutations take the same team lock. Always acquire team before preparation.
  await tx.$queryRaw`SELECT id FROM teams WHERE id=${teamId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM matchup_preparations WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
  return readPreparation(tx, ownerId, id);
}
export class LineupService {
  constructor(private db: PrismaClient) {}
  matrix(ownerId: string, teamId: string, filters: Filters) {
    return this.db.$transaction((tx) => loadContext(tx, ownerId, teamId, filters, {}), {
      isolationLevel: "RepeatableRead",
      timeout: 30000,
    });
  }
  list(ownerId: string, teamId: string) {
    return this.db.matchupPreparation.findMany({
      where: { ownerId, teamId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        createdAt: true,
        revision: true,
        selectedId: true,
        opponent: { select: { name: true } },
      },
    });
  }
  create(ownerId: string, input: z.infer<typeof preparationInput>) {
    return this.db.$transaction(async (tx) => {
      await homeTeam(tx, ownerId, input.teamId);
      if (
        input.opponentId &&
        !(await tx.team.findFirst({
          where: { id: input.opponentId, ownerId, kind: "OPPONENT" },
          select: { id: true },
        }))
      )
        throw missing();
      return tx.matchupPreparation.create({ data: { ownerId, ...input }, select: { id: true, revision: true } });
    });
  }
  read(ownerId: string, id: string) {
    return this.db.$transaction(
      async (tx) => {
        const p = await readPreparation(tx, ownerId, id);
        const confirmation = p.confirmation ? confirmationSchema.parse(p.confirmation) : null;
        const options = await tx.lineupOption.findMany({
          where: { preparationId: id, ownerId },
          orderBy: { key: "asc" },
          select: { id: true, outcome: true },
        });
        return {
          id: p.id,
          teamId: p.teamId,
          opponentId: p.opponentId,
          scoutingId: p.scoutingId,
          revision: p.revision,
          selectedId: p.selectedId,
          reason: p.reason,
          context: p.context ? contextSchema.parse(p.context) : null,
          confirmation,
          options: options.map((o) => ({
            ...(confirmation?.optionId === o.id ? confirmation.option : optionSchema.parse(o.outcome)),
            id: o.id,
          })),
        };
      },
      { isolationLevel: "RepeatableRead", timeout: 30000 },
    );
  }
  async generate(ownerId: string, id: string, input: z.infer<typeof generationInput>) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const p = await lockPreparation(tx, ownerId, id);
          if (p.selectedId || input.expectedRevision !== p.revision) throw conflict();
          const ctx = await loadContext(
            tx,
            ownerId,
            p.teamId,
            { source: input.source, patch: input.patch },
            input.locks,
          );
          if (ctx.members.length !== 6)
            throw new ApiError(409, "HOME_ROSTER_SIZE", "Cần đủ sáu cầu thủ đang hoạt động.");
          if (Object.values(input.locks).some((pid) => !ctx.members.some((m) => m.id === pid))) throw missing();
          const result = generate(ctx),
            revision = p.revision + 1;
          const options = result.options.map((o) => ({
            id: randomUUID(),
            ownerId,
            preparationId: id,
            revision,
            key: o.key,
            outcome: optionSchema.parse(o),
          }));
          await savePairs(tx, ownerId, ctx);
          await tx.lineupOption.deleteMany({ where: { ownerId, preparationId: id } });
          if (options.length) {
            await tx.lineupOption.createMany({ data: options });
            const rows = options.flatMap((o) =>
              [
                ...roles.map((role) => ({ role, playerId: o.outcome.starters[role] })),
                { role: null, playerId: o.outcome.bench },
              ].map((m) => ({ ...m, ownerId, optionId: o.id })),
            );
            await tx.lineupMember.createMany({ data: rows });
          }
          await tx.matchupPreparation.update({
            where: { id, ownerId },
            data: { context: ctx, revision, reason: result.reason },
          });
          return { revision, count: options.length, reason: result.reason };
        },
        { isolationLevel: "RepeatableRead", timeout: 45000 },
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        const adapter = e.meta?.driverAdapterError as { cause?: { originalCode?: string } } | undefined;
        if (e.code === "P2034" || (e.code === "P2010" && adapter?.cause?.originalCode === "40001"))
          throw conflict();
      }
      throw e;
    }
  }
  confirm(ownerId: string, optionId: string, expectedRevision: number, objective: Objective = "DEFAULT") {
    return this.db.$transaction(
      async (tx) => {
        const row = await tx.lineupOption.findFirst({
          where: { id: optionId, ownerId },
          select: { preparationId: true },
        });
        if (!row) throw missing();
        const p = await lockPreparation(tx, ownerId, row.preparationId);
        if (
          p.selectedId === optionId &&
          (expectedRevision === p.revision || expectedRevision === p.revision - 1)
        ) {
          const saved = confirmationSchema.parse(p.confirmation);
          if (saved.objective !== objective) throw conflict();
          return saved;
        }
        if (p.selectedId || p.revision !== expectedRevision) throw conflict();
        const record = await tx.lineupOption.findFirst({
          where: { id: optionId, ownerId, preparationId: p.id, revision: p.revision },
          include: { members: true },
        });
        if (!record) throw conflict();
        const ctx = contextSchema.parse(p.context),
          option = optionSchema.parse(record.outcome),
          active = await activeRoster(tx, ownerId, p.teamId);
        const sameRoster =
          active.length === 6 &&
          ctx.members.length === 6 &&
          active.every((r) =>
            ctx.members.some(
              (m) =>
                m.id === r.playerId &&
                m.membershipId === r.id &&
                m.primaryRole === r.primaryRole &&
                m.eligibleRoles.length === r.eligibleRoles.length &&
                m.eligibleRoles.every((role) => r.eligibleRoles.includes(role)),
            ),
          );
        const assignment = { ...option.starters, BENCH: option.bench };
        if (
          !sameRoster ||
          lockProblem(ctx.members, assignment) ||
          Object.entries(ctx.locks).some(([slot, id]) => assignment[slot as keyof typeof assignment] !== id) ||
          record.members.length !== 6 ||
          record.members.some((m) => m.playerId !== assignment[m.role ?? "BENCH"])
        )
          throw new ApiError(
            409,
            "ROSTER_CHANGED",
            "Roster hoặc vai trò đã thay đổi. Hãy sinh lại các phương án.",
          );
        const confirmation = confirmationSchema.parse({
          ...ctx,
          confirmedAt: new Date().toISOString(),
          revision: p.revision,
          optionId,
          preparationId: p.id,
          objective,
          teamId: p.teamId,
          opponentId: p.opponentId,
          option,
          pairs: option.pairKeys.map((k) => ctx.pairs[k]),
        });
        await tx.matchupPreparation.update({
          where: { id: p.id, ownerId },
          data: { revision: { increment: 1 }, selectedId: optionId, confirmation },
        });
        return confirmation;
      },
      { isolationLevel: "ReadCommitted", timeout: 30000 },
    );
  }
}
export type PreparationView = Awaited<ReturnType<LineupService["read"]>>;
