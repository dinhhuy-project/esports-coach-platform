import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { assertAdmin, assertLiveAdmin, forbidden, type Actor } from "@/modules/auth/authorization";
import { registeredRoster, tournamentRules, tournamentInput, tournamentPatch, registrationInput, rankEligibility, tournamentContext } from "./contracts";
import { storedRank } from "@/integrations/riot/contracts";
import type { z } from "zod";

const missing = () => new ApiError(404, "TOURNAMENT_NOT_FOUND", "Không tìm thấy giải hoặc đăng ký phù hợp.");
const stale = () => new ApiError(409, "STALE_REGISTRATION", "Luật hoặc đăng ký đã thay đổi. Tải lại và đăng ký lại danh sách.");
export class TournamentService {
  constructor(private db: PrismaClient) {}
  list() { return this.db.tournament.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }] }); }
  async read(id: string) {
    const row = await this.db.tournament.findUnique({ where: { id }, include: { entries: { include: { team: { select: { id: true, name: true } } }, orderBy: { registeredAt: "asc" } } } });
    if (!row) throw missing();
    return { ...row, rules: tournamentRules.parse(row.rules), entries: row.entries.map((e) => ({ ...e, roster: registeredRoster.parse(e.roster) })) };
  }
  create(actor: Actor, input: z.infer<typeof tournamentInput>) {
    assertAdmin(actor);
    input=tournamentInput.parse(input);
    return this.db.$transaction(async(tx)=>{await assertLiveAdmin(tx,actor);return tx.tournament.create({data:input});});
  }
  async change(actor: Actor, id: string, input: z.infer<typeof tournamentPatch>) {
    assertAdmin(actor);
    const { expectedRevision, ...data } = tournamentPatch.parse(input);
    return this.db.$transaction(async(tx)=>{
      await assertLiveAdmin(tx,actor);
      const result = await tx.tournament.updateManyAndReturn({ where: { id, revision: expectedRevision }, data: { ...data, revision: { increment: 1 } } });
      if (!result.length) throw stale();
      return result[0];
    });
  }
  register(actor: Actor, tournamentId: string, input: z.infer<typeof registrationInput>) {
    input = registrationInput.parse(input);
    return this.db.$transaction(async (tx) => {
      if(actor.role==="ADMIN") await assertLiveAdmin(tx,actor);
      else {
        const [current]=await tx.$queryRaw<{role:string;disabled:boolean}[]>`SELECT role,disabled FROM users WHERE id=${actor.id}::uuid FOR SHARE`;
        if(!current || current.disabled || current.role!=="USER")throw forbidden();
      }
      await tx.$queryRaw`SELECT id FROM tournaments WHERE id=${tournamentId}::uuid FOR UPDATE`;
      const tournament = await tx.tournament.findUnique({ where: { id: tournamentId } });
      if (!tournament) throw missing();
      await tx.$queryRaw`SELECT id FROM teams WHERE id=${input.teamId}::uuid FOR UPDATE`;
      const team = await tx.team.findFirst({ where: { id: input.teamId, ...(actor.role === "ADMIN" ? {} : { coachId: actor.id, kind: "HOME" as const }) } });
      if (!team) throw missing();
      const old = await tx.tournamentEntry.findUnique({ where: { tournamentId_teamId: { tournamentId, teamId: team.id } } });
      if ((old?.revision ?? -1) !== input.expectedRevision) throw stale();
      const members = await tx.teamRoster.findMany({ where: { teamId: team.id, ownerId: team.ownerId, activeTo: null, playerId: { in: input.playerIds } }, include: { player: true } });
      if (members.length !== 6) throw new ApiError(422, "REGISTRATION_ROSTER", "Sáu tuyển thủ phải đang thuộc đội được đăng ký.");
      // Rank refresh uses a player row lock too. Team -> player is the common order.
      const selected = [...input.playerIds].sort();
      await tx.$queryRaw`SELECT id FROM players WHERE id=ANY(${selected}::uuid[]) ORDER BY id FOR SHARE`;
      const players = await tx.player.findMany({ where: { id: { in: selected }, ownerId: team.ownerId } });
      const rules = tournamentRules.parse(tournament.rules), now = new Date();
      const roster = registeredRoster.parse(input.playerIds.map((id) => {
        const member = members.find((m) => m.playerId === id)!;
        const player = players.find((p) => p.id === id)!;
        const rank = rules.queueId === 420 ? player.soloRank : player.flexRank;
        const reason = rankEligibility(rules, rank, player.platform, now);
        if (reason) throw new ApiError(422, "RANK_INELIGIBLE", player.displayName + ": " + reason);
        const parsed = storedRank.safeParse(rank);
        return { playerId: id, membershipId: member.id, name: player.displayName, primaryRole: member.primaryRole, eligibleRoles: member.eligibleRoles, rank: parsed.success ? parsed.data : null };
      }));
      const data = { roster, ruleVersion: tournament.revision, registeredAt: now };
      return old ? tx.tournamentEntry.update({ where: { id: old.id }, data: { ...data, revision: { increment: 1 } } })
        : tx.tournamentEntry.create({ data: { ...data, tournamentId, teamId: team.id, ownerId: team.ownerId, kind: team.kind } });
    }, { timeout: 30000 });
  }
}

export async function preparationTournament(tx: Prisma.TransactionClient, ownerId: string, teamId: string, opponentId: string | null, tournamentId?: string) {
  if (!tournamentId || !opponentId || teamId === opponentId) throw new ApiError(422, "TOURNAMENT_REQUIRED", "Chọn giải và hai đội khác nhau đã đăng ký đủ sáu người.");
  await tx.$queryRaw`SELECT id FROM tournaments WHERE id=${tournamentId}::uuid FOR SHARE`;
  const tournament = await tx.tournament.findUnique({ where: { id: tournamentId } });
  if (!tournament) throw missing();
  const entries = await tx.tournamentEntry.findMany({ where: { tournamentId, teamId: { in: [teamId, opponentId] } } });
  const home = entries.find((e) => e.teamId === teamId && e.ownerId === ownerId), away = entries.find((e) => e.teamId === opponentId);
  if (!home || !away) throw missing();
  await tx.$queryRaw`SELECT id FROM teams WHERE id=ANY(${[teamId,opponentId].sort()}::uuid[]) ORDER BY id FOR SHARE`;
  for (const entry of [home, away]) {
    if (entry.ruleVersion !== tournament.revision) throw stale();
    const roster = registeredRoster.parse(entry.roster);
    const active = await tx.teamRoster.findMany({ where: { teamId: entry.teamId, activeTo: null, id: { in: roster.map((r) => r.membershipId) } } });
    if (active.length !== 6 || roster.some((r)=>!active.some((m)=>m.id===r.membershipId && m.playerId===r.playerId && m.primaryRole===r.primaryRole && m.eligibleRoles.length===r.eligibleRoles.length && m.eligibleRoles.every((role)=>r.eligibleRoles.includes(role)))))
      throw new ApiError(409, "REGISTRATION_CHANGED", "Thành viên hoặc vai trò đã đổi. Đăng ký lại sáu người trước khi chuẩn bị trận.");
  }
  return { tournamentId, registrationId: home.id, opponentRegistrationId: away.id,
    tournamentContext: tournamentContext.parse({ tournamentId, name: tournament.name, ruleVersion: tournament.revision, rules: tournament.rules,
      home: { id: home.id, revision: home.revision, roster: home.roster }, away: { id: away.id, revision: away.revision, roster: away.roster } }) };
}
