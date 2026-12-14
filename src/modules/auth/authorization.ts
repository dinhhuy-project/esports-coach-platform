import "server-only";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export type Actor = { id: string; role: "ADMIN" | "USER" };
export const forbidden = () => new ApiError(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.");
export function assertAdmin(actor: Actor) { if (actor.role !== "ADMIN") throw forbidden(); }
export async function assertLiveAdmin(tx: Prisma.TransactionClient, actor: Actor) {
  assertAdmin(actor);
  // Same lock as privilege changes and bootstrap: role cannot be revoked between check and write.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(63910821)`;
  if (!await tx.user.findFirst({where:{id:actor.id,role:"ADMIN",disabled:false},select:{id:true}})) throw forbidden();
}

// Explicit read/sync sharing applies only to public team/player evidence, never private plans.
export async function resourceOwner(actor: Actor, kind: "team" | "player" | "preparation" | "draft" | "series" | "lineup" | "job" | "report", id: string, permission: "read" | "write" | "sync" = "write") {
  const db = getDb();
  const row = kind === "team" ? await db.team.findUnique({ where: { id }, select: { ownerId: true, kind: true, coachId: true } })
    : kind === "player" ? await db.player.findUnique({ where: { id }, select: { ownerId: true } })
    : kind === "preparation" ? await db.matchupPreparation.findUnique({ where: { id }, select: { ownerId: true, home: {select:{coachId:true}} } })
    : kind === "draft" ? await db.draftPlan.findUnique({ where: { id }, select: { ownerId: true, preparation:{select:{home:{select:{coachId:true}}}} } })
    : kind === "series" ? await db.matchSeries.findUnique({ where: { id }, select: { ownerId: true, preparation:{select:{home:{select:{coachId:true}}}} } })
    : kind === "lineup" ? await db.lineupOption.findUnique({ where: { id }, select: { ownerId: true, preparation:{select:{home:{select:{coachId:true}}}} } })
    : kind === "report" ? await db.scoutingReport.findUnique({ where: { id }, select: { ownerId: true } })
    : await db.syncJob.findUnique({ where: { id }, select: { ownerId: true, playerId: true } });
  if (!row) throw new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên hoặc quyền truy cập.");
  if (actor.role === "ADMIN") return row.ownerId;
  if (kind === "team") {
    const team = row as { ownerId: string; kind: string; coachId:string|null };
    if (permission === "read" && (team.ownerId === actor.id || team.kind === "HOME" || await db.tournamentEntry.count({ where: { teamId: id } }))) return team.ownerId;
    if (team.coachId === actor.id && team.kind === "HOME") return team.ownerId;
  } else if (kind === "player" || kind === "job") {
    const playerId = kind === "job" ? ("playerId" in row ? String(row.playerId) : id) : id;
    const rosters = await db.teamRoster.findMany({ where: { playerId, activeTo: null }, select: { teamKind: true, teamId: true, team:{select:{coachId:true}} } });
    if (permission !== "write" && (row.ownerId === actor.id || (rosters.some((r) => r.teamKind === "HOME") || await db.tournamentEntry.count({ where: { teamId: { in: rosters.map((r) => r.teamId) } } })))) return row.ownerId;
    if ((!rosters.length && row.ownerId === actor.id) || rosters.some((r)=>r.team.coachId===actor.id)) return row.ownerId;
  } else if (kind==="report") {
    if(await db.scoutingReport.count({where:{id,preparedForTeam:{coachId:actor.id}}}) || (row.ownerId===actor.id && !await db.scoutingReport.count({where:{id,preparedForTeamId:{not:null}}})) || await db.matchupPreparation.count({where:{scoutingId:id,home:{coachId:actor.id}}})) return row.ownerId;
  } else {
    const scoped=row as {home?:{coachId:string|null};preparation?:{home:{coachId:string|null}}};
    const coachId=scoped.home?.coachId??scoped.preparation?.home.coachId;
    if(coachId===actor.id) return row.ownerId;
  }
  // Do not reveal another coach's private resource by distinguishing 403 from 404.
  throw new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên hoặc quyền truy cập.");
}
