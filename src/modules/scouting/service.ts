import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { rules, scoutingVersion } from "@/config/scouting";
import { algorithmVersion } from "@/config/player-analytics";
import { ApiError } from "@/lib/api";
import { reportSchema, scoutPlayer, teamResults, type TeamGame } from "@/engines/scouting/report";
import type { Filters } from "@/engines/player/types";
import { statsSchema } from "@/integrations/riot/contracts";
import { loadGames } from "@/modules/analytics/service";
const missing = () =>
  new ApiError(404, "NOT_FOUND", "Không tìm thấy đối thủ, báo cáo hoặc hồ sơ chuẩn bị tương ứng.");

async function teamGames(
  tx: Prisma.TransactionClient,
  ownerId: string,
  opponentId: string,
  f: Filters,
  asOf: Date,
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
export class ScoutingService {
  constructor(private db: PrismaClient) {}
  generate(ownerId: string, opponentId: string, filters: Filters) {
    return this.db.$transaction(
      async (tx) => {
        const opponent = await tx.team.findFirst({
          where: { id: opponentId, ownerId, kind: "OPPONENT" },
          select: {
            name: true,
            rosters: {
              where: { activeTo: null },
              orderBy: [{ activeFrom: "asc" }, { id: "asc" }],
              select: {
                primaryRole: true,
                player: { select: { id: true, displayName: true, gameName: true, tagLine: true } },
              },
            },
          },
        });
        if (!opponent) throw missing();
        const asOf = new Date(),
          players = [];
        for (const { player, primaryRole } of opponent.rosters) {
          const games = await loadGames(tx, ownerId, player.id, filters, asOf);
          players.push({
            id: player.id,
            name: player.displayName,
            riotId: player.gameName + "#" + player.tagLine,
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
          team: teamResults(await teamGames(tx, ownerId, opponentId, filters, asOf)),
        });
        const report = await tx.scoutingReport.create({
          data: { ownerId, opponentId, computedAt: asOf, evidence },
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
        select: { opponentId: true },
      });
      if (!report) throw missing();
      const where = { ownerId, id: preparationId, opponentId: report.opponentId };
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
