import {statsSchema} from "@/integrations/riot/contracts";
import type {z} from "zod";
import {matchWindow} from "@/config/match-window";
import {currentWindowProfile} from "@/modules/analytics/service";
import type {Profile} from "@/engines/player/types";
import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { lineupVersion, styleAxes, scoringWeights } from "@/config/lineup";
import { byKey } from "@/engines/player/math";
import { profileSchema, timelinePayload } from "@/engines/player/types";
import { pairMatrix, type SharedGame } from "@/engines/lineup/synergy";
import { contextSchema, type Locks, type Member, type LineupContext } from "@/engines/lineup/types";
import { ApiError } from "@/lib/api";
import { teamMissing } from "@/modules/teams/ownership";
import type { Filters } from "./contracts";

type Tx = Prisma.TransactionClient;
export async function homeTeam(tx: Tx, ownerId: string, teamId: string) {
  const team = await tx.team.findFirst({
    where: { id: teamId, ownerId },
    select: { id: true, name: true, kind: true },
  });
  if (!team) throw teamMissing();
  if (team.kind !== "HOME")
    throw new ApiError(409, "HOME_REQUIRED", "Chỉ đội nhà có ma trận và đội hình xuất phát.");
  return team;
}
export function activeRoster(tx: Tx, ownerId: string, teamId: string, playerIds?: string[]) {
  return tx.teamRoster.findMany({
    where: { teamId, ownerId, activeTo: null, ...(playerIds ? { playerId: { in: playerIds } } : {}) },
    orderBy: { homeSlot: "asc" },
    select: {
      id: true,
      playerId: true,
      player: { select: { displayName: true } },
      primaryRole: true,
      eligibleRoles: true,
    },
  });
}
export async function sharedGames(
  tx: Tx,
  ownerId: string,
  teamId: string,
  filters: Filters,
  asOf: Date,
  queueId: 420 | 440 = 420,
  playerIds?: string[],
): Promise<(SharedGame & { endedAt: string;timelineAvailable:boolean;slots:(SharedGame["slots"][number]&{stats:z.infer<typeof statsSchema>|null;championId:number})[] })[]> {
  const shared = await tx.$queryRaw<{ match_id: string; players: Record<string, string> }[]>`
    WITH recent AS (
      SELECT r.player_id,h.match_id,h.slot FROM team_rosters r JOIN players a ON a.id=r.player_id AND a.owner_id=r.owner_id
      CROSS JOIN LATERAL (
        SELECT m.id AS match_id,p.participant_slot AS slot FROM match_participants p JOIN matches m ON m.id=p.match_id AND m.owner_id=p.owner_id
        WHERE (p.player_id=r.player_id OR (p.player_id IS NULL AND p.external_puuid=a.puuid)) AND p.owner_id=r.owner_id ${queueId===420?Prisma.sql`AND p.role IS NOT NULL`:Prisma.empty} AND m.source=${filters.source}::"MatchSource"
          AND m.queue_id=${queueId} AND m.duration_seconds>=300 AND m.played_at+m.duration_seconds*interval '1 second'<=${asOf}
          ${filters.patch ? Prisma.sql`AND m.patch=${filters.patch}` : Prisma.empty}
        ORDER BY m.played_at DESC,m.external_match_id COLLATE "C" LIMIT ${matchWindow}
      ) h WHERE r.team_id=${teamId}::uuid AND r.owner_id=${ownerId}::uuid AND r.active_to IS NULL
      ${playerIds ? Prisma.sql`AND r.player_id=ANY(${playerIds}::uuid[])` : Prisma.empty}
    ) SELECT match_id,jsonb_object_agg(slot,player_id) AS players FROM recent GROUP BY match_id HAVING count(DISTINCT player_id)>1`;
  const windows = new Map(shared.map((row) => [row.match_id, row.players]));
  const matches = await tx.match.findMany({
    orderBy:[{playedAt:"desc"},{externalMatchId:"asc"}],
    where: { ownerId, id: { in: [...windows.keys()] } },
    select: {
      id: true,
      externalMatchId: true,
      winningSide: true,
      playedAt:true,
      durationSeconds: true,
      participants: { select: { participantSlot: true, role: true, side: true,stats:true,championId:true } },
      timeline: { select: { status: true, payload: true } },
    },
  });
  return matches.map((m) => {
    const timeline = m.timeline?.status === "AVAILABLE" ? timelinePayload.safeParse(m.timeline.payload) : null;
    const credits: SharedGame["credits"] = [];
    if (timeline?.success)
      for (const frame of timeline.data.frames)
        for (const e of frame.events) {
          if (!e.killerId || !e.assistingParticipantIds || e.timestamp > m.durationSeconds * 1000) continue;
          if (e.type === "CHAMPION_KILL" || e.type === "ELITE_MONSTER_KILL" || e.type === "BUILDING_KILL")
            credits.push({
              kind: e.type === "CHAMPION_KILL" ? "kills" : "objectives",
              killer: e.killerId,
              assists: e.assistingParticipantIds,
            });
        }
    return {
      id: m.externalMatchId,
      at:m.playedAt.toISOString(),
      endedAt:new Date(m.playedAt.getTime()+m.durationSeconds*1000).toISOString(),
      winner: m.winningSide,
      timelineAvailable:timeline?.success??false,
      credits,
      slots: m.participants.map((p) => ({
        slot: p.participantSlot,
        id: windows.get(m.id)?.[p.participantSlot] ?? null,
        role: p.role,
        side: p.side,
        stats:(()=>{const parsed=statsSchema.safeParse(p.stats);return parsed.success?parsed.data:null;})(),
        championId:p.championId,
      })),
    };
  });
}
export async function loadContext(
  tx: Tx,
  ownerId: string,
  teamId: string,
  filters: Filters,
  locks: Locks,
  playerIds?: string[],
): Promise<LineupContext> {
  await homeTeam(tx, ownerId, teamId);
  const roster = await activeRoster(tx, ownerId, teamId, playerIds),
    asOf = new Date();
  if (roster.length > 6) throw new ApiError(409, "REGISTRATION_REQUIRED", "Chọn hồ sơ chuẩn bị thuộc giải để phân tích đúng sáu tuyển thủ đã đăng ký.");
  const members: Member[] = roster.map((r) => ({
    id: r.playerId,
    membershipId: r.id,
    name: r.player.displayName,
    primaryRole: r.primaryRole!, // Enforced for HOME by roster_valid_roles.
    eligibleRoles: r.eligibleRoles,
    profiles: {},
  }));
  const profiles = await tx.playerRoleProfile.findMany({
    where: {
      queueId: 420,
      ownerId,
      playerId: { in: members.map((p) => p.id) },
      source: filters.source,
      computedAt: { lte: asOf },
    },
    select: { playerId: true, role: true, profile: true },
  });
  const profileCache=new Map<string,Profile[]>();
  for (const row of profiles) {
    const p = await currentWindowProfile(tx,ownerId,row.playerId,profileSchema.parse(row.profile),profileCache),
      m = members.find((m) => m.id === row.playerId)!;
    if (
      !m.eligibleRoles.includes(row.role) ||
      p.role !== row.role ||
      p.source !== filters.source ||
      p.patch !== filters.patch ||
      p.asOf > asOf.toISOString()
    )
      continue;
    m.profiles[row.role] = {
      asOf: p.asOf,
      version: p.version,
      sample: p.sample,
      valid: p.valid,
      coverage: p.coverage,
      confidence: p.confidence,
      limit: p.limit,
      patch: p.patch,
      performance: p.performance,
      consistency: p.consistency,
      mid: p.phases.mid,
      championPool: p.pool.map(({ id, name, games }) => ({ id, name, games })),
      matchIds: p.history.map((g) => g.id),
      signals: byKey(styleAxes, (axis) => (axis === "early" || axis === "late" ? p.phases[axis] : p.radar[axis])),
    };
  }
  const pairs = pairMatrix(members, await sharedGames(tx, ownerId, teamId, filters, asOf));
  return contextSchema.parse({
    version: lineupVersion,
    weights: scoringWeights,
    asOf: asOf.toISOString(),
    ...filters,
    queue: 420,
    limit: matchWindow,
    members,
    pairs,
    locks,
  });
}
export async function savePairs(tx: Tx, ownerId: string, ctx: LineupContext) {
  if(ctx.queue!==420)throw new ApiError(422,"INVALID_QUEUE","Cache cặp chỉ dành cho Solo/Duo.");
  const rows = Object.values(ctx.pairs).map((p) => ({
    a: p.a,
    b: p.b,
    ra: p.roleA,
    rb: p.roleB,
    evidence: {
      version: ctx.version,
      source: ctx.source,
      patch: ctx.patch,
      limit: ctx.limit,
      queue: ctx.queue,
      asOf: ctx.asOf,
      pair: p,
    },
  }));
  if (!rows.length) return;
  await tx.$executeRaw`
    INSERT INTO player_synergies(owner_id,player_a,player_b,role_a,role_b,source,computed_at,evidence)
    SELECT ${ownerId}::uuid,a,b,ra,rb,${ctx.source}::"MatchSource",${new Date(ctx.asOf)},evidence
      FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) r(a uuid,b uuid,ra "Role",rb "Role",evidence jsonb)
      ORDER BY a,b,ra,rb
    ON CONFLICT(player_a,player_b,role_a,role_b,source) DO UPDATE SET computed_at=EXCLUDED.computed_at,evidence=EXCLUDED.evidence
      WHERE player_synergies.computed_at<=EXCLUDED.computed_at`;
}
