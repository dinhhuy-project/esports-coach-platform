import {boundedMatchWindow,matchWindow} from "@/config/match-window";
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { rules, scoutingVersion } from "@/config/scouting";
import { algorithmVersion } from "@/config/player-analytics";
import { ApiError } from "@/lib/api";
import { reportSchema, scoutPlayer, teamResults, type TeamGame } from "@/engines/scouting/report";
import type { Filters } from "@/engines/player/types";
import { statsSchema } from "@/integrations/riot/contracts";
import { checkpointSchema } from "@/modules/sync/checkpoint";
import { loadGames } from "@/modules/analytics/service";
import { tournamentContext } from "@/modules/tournaments/contracts";
const missing = () =>
  new ApiError(404, "NOT_FOUND", "Không tìm thấy đối thủ, báo cáo hoặc hồ sơ chuẩn bị tương ứng.");

async function teamGames(
  tx: Prisma.TransactionClient,
  ownerId: string,
  opponentId: string,
  f: Filters,
  asOf: Date,
  playerIds?: string[],
) {
  // A side qualifies only with five distinct known current members. Exclude intra-roster matches.
  const rows = await tx.$queryRaw<
    {
      id: string;
      patch: string;
      at: Date;
      side: "BLUE" | "RED";
      members: string[];
      stats: unknown[];
      win: boolean | null;
    }[]
  >`
    WITH qualifying AS (
      SELECT m.id, p.side, array_agg(r.player_id::text ORDER BY p.participant_slot) AS members, jsonb_agg(p.stats ORDER BY p.participant_slot) AS stats
      FROM matches m JOIN match_participants p ON p.match_id=m.id AND p.owner_id=m.owner_id
      JOIN players a ON a.owner_id=p.owner_id AND
        (a.id=p.player_id OR (p.player_id IS NULL AND a.puuid=p.external_puuid))
      JOIN team_rosters r ON r.player_id=a.id AND r.owner_id=a.owner_id
      WHERE m.owner_id=${ownerId}::uuid AND r.team_id=${opponentId}::uuid AND r.active_to IS NULL
        ${playerIds ? Prisma.sql`AND a.id=ANY(${playerIds}::uuid[])` : Prisma.empty}
        AND m.source=${f.source}::"MatchSource" AND m.queue_id=440 AND m.duration_seconds>=300
        AND m.played_at+m.duration_seconds*interval '1 second'<=${asOf}
        ${f.patch ? Prisma.sql`AND m.patch=${f.patch}` : Prisma.empty}
      GROUP BY m.id,p.side HAVING count(*)=5 AND count(DISTINCT r.player_id)=5
    ) SELECT m.external_match_id AS id,m.patch,m.played_at AS at,q.side,q.members,q.stats,
        (m.winning_side=q.side) AS win
      FROM qualifying q JOIN matches m ON m.id=q.id
      WHERE NOT EXISTS(SELECT 1 FROM qualifying other WHERE other.id=q.id AND other.side<>q.side)
      ORDER BY m.played_at DESC,m.external_match_id COLLATE "C" LIMIT ${f.limit}`;
  return rows.map(({ stats, at, ...r }): TeamGame => {
    const data = stats.map((s) => statsSchema.safeParse(s));
    function leader(key: "goldEarned" | "totalDamageDealtToChampions") {
      const values = data.map((v) => (v.success ? v.data[key] : null));
      if (values.some((v) => v === null)) return null;
      const maximum = Math.max(...values.map((v) => v ?? 0));
      return maximum > 0 && values.filter((v) => v === maximum).length === 1
        ? r.members[values.indexOf(maximum)]
        : null;
    }
    return {
      ...r,
      at: at.toISOString(),
      goldLeader: leader("goldEarned"),
      damageLeader: leader("totalDamageDealtToChampions"),
    };
  });
}
async function verifiedRiotId(
  tx: Prisma.TransactionClient,
  ownerId: string,
  player: { id: string; gameName: string; tagLine: string; platform: string; puuid: string | null },
) {
  if (!player.puuid) return null;
  const { gameName, tagLine, platform } = player;
  const job = await tx.syncJob.findFirst({
    where: {
      ownerId, playerId: player.id, checkpoint: { path: ["identity"], equals: { gameName, tagLine, platform } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { checkpoint: true, errorCode: true },
  });
  if (job?.errorCode === "IDENTITY_CHANGED")
    throw new ApiError(409, "IDENTITY_CHANGED", `Hãy kiểm tra và đồng bộ lại Riot ID ${gameName}#${tagLine} trước khi tạo báo cáo.`);
  const proof = checkpointSchema.safeParse(job?.checkpoint);
  return proof.success && proof.data.puuid === player.puuid ? gameName + "#" + tagLine : null;
}

export class ScoutingService {
  constructor(private db: PrismaClient) {}
  generate(ownerId: string, opponentId: string, filters: Filters, preparationId?: string) {
    filters={...filters,limit:boundedMatchWindow(filters.limit)};
    return this.db.$transaction(
      async (tx) => {
        const prep = preparationId ? await tx.matchupPreparation.findFirst({where:{id:preparationId,ownerId,opponentId},select:{tournamentContext:true,teamId:true}}) : null;
        if (preparationId && !prep) throw missing();
        const selected = prep?.tournamentContext ? tournamentContext.parse(prep.tournamentContext).away.roster.map((r)=>r.playerId) : undefined;
        const opponent = await tx.team.findFirst({
          where: { id: opponentId, OR: [{ ownerId, kind: "OPPONENT" }, { kind: "HOME" }, { registrations: { some: {} } }] },
          select: {
            name: true,
            ownerId: true,
            rosters: {
              where: { activeTo: null, ...(selected ? {playerId:{in:selected}} : {}) },
              orderBy: [{ activeFrom: "asc" }, { id: "asc" }],
              select: {
                primaryRole: true,
                player: { select: { id: true, displayName: true, gameName: true, tagLine: true, platform: true, puuid: true } },
              },
            },
          },
        });
        if (!opponent) throw missing();
        if (selected && opponent.rosters.length !== 6)
          throw new ApiError(409,"REGISTRATION_CHANGED","Roster đối thủ đã thay đổi so với đăng ký. Kiểm tra lại danh sách dự giải.");
        const asOf = new Date(),
          players = [];
        for (const { player, primaryRole } of opponent.rosters) {
          const riotId = filters.source === "RIOT" ? await verifiedRiotId(tx, opponent.ownerId, player) : player.gameName + "#" + player.tagLine;
          const games = await loadGames(tx, opponent.ownerId, player.id, filters, asOf);
          players.push({
            id: player.id,
            name: player.displayName,
            riotId,
            declaredRole: primaryRole,
            roles: scoutPlayer(games, filters, asOf.toISOString()),
          });
        }
        const evidence = reportSchema.parse({
          version: scoutingVersion,
          rules,
          profileVersion: algorithmVersion,
          asOf: asOf.toISOString(),
          opponentId,
          name: opponent.name,
          filters,
          individualQueue: 420,
          teamQueue: 440,
          players,
          team: teamResults(await teamGames(tx, opponent.ownerId, opponentId, filters, asOf, selected), asOf.toISOString()),
        });
        const report = await tx.scoutingReport.create({
          data: { ownerId, opponentId, computedAt: asOf, evidence, preparedForTeamId:prep?.teamId },
          select: { id: true },
        });
        return { id: report.id, evidence };
      },
      { isolationLevel: "RepeatableRead", timeout: 60000 },
    );
  }
  async read(ownerId: string, opponentId: string, id: string) {
    const row = await this.db.scoutingReport.findFirst({
      where: { ownerId, opponentId, id },
      select: { evidence: true },
    });
    if (!row) throw missing();
    return reportSchema.parse(row.evidence);
  }
  attach(ownerId: string, preparationId: string, reportId: string) {
    return this.db.$transaction(async (tx) => {
      const report = await tx.scoutingReport.findFirst({
        where: { ownerId, id: reportId },
        select: { opponentId: true, evidence: true },
      });
      if (!report) throw missing();
      const where = { ownerId, id: preparationId, opponentId: report.opponentId };
      const evidence = reportSchema.parse(report.evidence);
      if (evidence.version === "scouting-1.0.0" && evidence.filters.source === "RIOT" &&
          (evidence.team.games.length || evidence.players.some(p => p.roles.length))) {
        const current = await tx.matchupPreparation.findFirst({ where, select: { scoutingId: true } });
        if (!current) throw missing();
        if (current.scoutingId === reportId) return { preparationId, reportId };
        if (current.scoutingId) throw new ApiError(409, "SCOUTING_CONFIRMED", "Hồ sơ đã chốt một báo cáo khác.");
        throw new ApiError(409, "SCOUTING_REFRESH_REQUIRED", "Hãy tạo lại báo cáo để xác minh Riot ID trước khi chốt.");
      }
      const target = await tx.matchupPreparation.findFirst({where,select:{tournamentContext:true,scoutingId:true}});
      if(!target)throw missing();
      if(target.scoutingId===reportId)return {preparationId,reportId};
      if(evidence.filters.limit>matchWindow)throw new ApiError(409,"WINDOW_CHANGED","Tạo lại báo cáo theo tối đa 20 trận trước khi chốt.");
      if(target.tournamentContext){
        const players=tournamentContext.parse(target.tournamentContext).away.roster;
        if(evidence.players.length!==6 || players.some((p)=>!evidence.players.some((r)=>r.id===p.playerId)))
          throw new ApiError(409,"SCOUTING_REGISTRATION","Tạo báo cáo từ hồ sơ chuẩn bị để dùng đúng sáu tuyển thủ đăng ký của đối thủ.");
      }
      const attached = await tx.matchupPreparation.updateMany({
        where: { ...where, scoutingId: null },
        data: { scoutingId: reportId },
      });
      if (!attached.count) {
        const current = await tx.matchupPreparation.findFirst({ where, select: { scoutingId: true } });
        if (!current) throw missing();
        if (current.scoutingId !== reportId)
          throw new ApiError(409, "SCOUTING_CONFIRMED", "Hồ sơ đã chốt một báo cáo khác.");
      }
      return { preparationId, reportId };
    });
  }
}
