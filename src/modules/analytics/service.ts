import {boundedMatchWindow,matchWindow} from "@/config/match-window";
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { z } from "zod";
import { type Role } from "@/config/player-analytics";
import { rankedOverview } from "@/engines/player/overview";
import { calculateProfiles } from "@/engines/player/profile";
import { profileSchema, timelinePayload, type Filters, type Game, type Profile, type Source, type RankedQueue } from "@/engines/player/types";
import { statsSchema } from "@/integrations/riot/contracts";
import { playerMissing } from "@/modules/players/service";
import { ApiError } from "@/lib/api";
import { decisionsSchema, overrideInput } from "./contracts";

const pageSize = 5;
export async function loadGames(
  tx: Prisma.TransactionClient,
  ownerId: string,
  playerId: string,
  filters: Filters,
  asOf: Date,
): Promise<Game[]> {
  // Limit the finished sample before reading timeline JSON. A matching player slot is required.
  const rows = await tx.$queryRaw<{ id: string; slot: number }[]>`
    SELECT m.id, p.participant_slot AS slot FROM matches m JOIN match_participants p ON p.match_id=m.id AND p.owner_id=m.owner_id
    JOIN players a ON a.owner_id=p.owner_id AND a.id=${playerId}::uuid
      AND (a.id=p.player_id OR (p.player_id IS NULL AND a.puuid=p.external_puuid))
    WHERE m.owner_id=${ownerId}::uuid AND p.role IS NOT NULL
      AND m.source=${filters.source}::"MatchSource" AND m.queue_id=${filters.queueId ?? 420} AND m.duration_seconds>=300
      AND m.played_at<=${asOf} AND m.played_at + m.duration_seconds * interval '1 second' <= ${asOf}
      ${filters.patch ? Prisma.sql`AND m.patch=${filters.patch}` : Prisma.empty}
    ORDER BY m.played_at DESC, m.external_match_id COLLATE "C" ASC LIMIT ${boundedMatchWindow(filters.limit)}`;
  const ownSlots = new Map(rows.map((r) => [r.id, r.slot]));
  const matches = await tx.match.findMany({
    where: { ownerId, id: { in: [...ownSlots.keys()] } },
    select: {
      id: true,
      externalMatchId: true,
      playedAt: true,
      durationSeconds: true,
      queueId: true,
      winningSide: true,
      source: true,
      patch: true,
      timeline: { select: { status: true, payload: true } },
      participants: {
        orderBy: { participantSlot: "asc" },
        select: {
          participantSlot: true,
          side: true,
          role: true,
          stats: true,
          champion: { select: { id: true, name: true } },
        },
      },
    },
  });
  return matches.flatMap((match) => {
    const own = match.participants.find((p) => p.participantSlot === ownSlots.get(match.id));
    if (!own) return [];
    const timeline =
      match.timeline?.status === "AVAILABLE" ? timelinePayload.safeParse(match.timeline.payload) : null;
    return [
      {
        id: match.externalMatchId,
        playedAt: match.playedAt.toISOString(),
        duration: match.durationSeconds,
        queueId: match.queueId,
        winningSide: match.winningSide,
        source: match.source,
        patch: match.patch,
        ownSlot: own.participantSlot,
        championId: own.champion.id,
        championName: own.champion.name,
        frames: timeline?.success ? timeline.data.frames : [],
        slots: match.participants.map((p) => {
          const stats = statsSchema.safeParse(p.stats);
          return { slot: p.participantSlot, side: p.side, role: p.role, stats: stats.success ? stats.data : null };
        }),
      },
    ];
  });
}

export class AnalyticsService {
  constructor(private readonly db: PrismaClient) {}
  private async write<T>(ownerId: string, playerId: string, action: (tx: Prisma.TransactionClient) => Promise<T>) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            const locked = await tx.$queryRaw<
              { id: string }[]
            >`SELECT id FROM players WHERE id=${playerId}::uuid AND owner_id=${ownerId}::uuid FOR NO KEY UPDATE`;
            if (!locked.length) throw playerMissing();
            return action(tx);
          },
          { isolationLevel: "RepeatableRead", timeout: 30000 },
        );
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034")) throw err;
        if (attempt >= 3) throw new ApiError(409, "PROFILE_BUSY", "Hồ sơ đang được cập nhật. Hãy thử lại.");
      }
    }
  }
  async refresh(ownerId: string, playerId: string, filters: Filters) {
    filters={...filters,limit:boundedMatchWindow(filters.limit)};
    return this.write(ownerId, playerId, async (tx) => {
      const asOf = new Date();
      const games = await loadGames(tx, ownerId, playerId, filters, asOf);
      const profiles = calculateProfiles(games, filters, asOf.toISOString());
      for (const p of profiles) {
        const data = { algorithmVersion: p.version, computedAt: asOf, profile: profileSchema.parse(p) };
        await tx.playerRoleProfile.upsert({
          where: { playerId_role_source_queueId: { playerId, role: p.role, source: p.source, queueId: p.queueId } },
          create: { ownerId, playerId, role: p.role, source: p.source, queueId: p.queueId, ...data },
          update: data,
        });
      }
      return { computedAt: asOf.toISOString(), samples: profiles.map(({ role, sample }) => ({ role, sample })) };
    });
  }
  async read(ownerId: string, playerId: string, source: Source, role?: Role, page = 1, queueId: RankedQueue = 420) {
    if (!(await this.db.player.findFirst({ where: { id: playerId, ownerId }, select: { id: true } })))
      throw playerMissing();
    const rows = await this.db.playerRoleProfile.findMany({
      where: { ownerId, playerId, source, queueId },
      orderBy: { role: "asc" },
      select: { profile: true, overrides: true },
    });
    const parsed=await this.db.$transaction(async tx=>{
      const cache=new Map<string,Profile[]>(),result=[];
      for(const row of rows)result.push({...row,profile:await currentWindowProfile(tx,ownerId,playerId,profileSchema.parse(row.profile),cache)});
      return result;
    },{isolationLevel:"RepeatableRead",timeout:30000});
    return {
      overview: rankedOverview(parsed.map((r) => r.profile)),
      profiles: parsed.filter((r) => !role || r.profile.role === role).map((row) => {
        const { history, ...profile } = row.profile;
        const visible = history.slice((page - 1) * pageSize, page * pageSize);
        const decisions = decisionsSchema.parse(row.overrides);
        return {
          ...profile,
          pool: profile.pool.map((champion) => ({ ...champion, decision: decisions[champion.id] ?? null })),
          history: visible,
          page,
          pages: Math.ceil(history.length / pageSize),
        };
      }),
    };
  }
  async classify(ownerId: string, playerId: string, input: Omit<z.infer<typeof overrideInput>, "queueId"> & { queueId?: RankedQueue }) {
    return this.write(ownerId, playerId, async (tx) => {
      const key = { playerId, role: input.role, source: input.source, queueId: input.queueId ?? 420 };
      const row = await tx.playerRoleProfile.findFirst({ where: { ownerId, ...key } });
      if (!row || !profileSchema.parse(row.profile).pool.some((c) => c.id === input.championId)) {
        throw new ApiError(404, "POOL_ENTRY_NOT_FOUND", "Không tìm thấy tướng trong hồ sơ này.");
      }
      const decisions = decisionsSchema.parse(row.overrides);
      const decision = {
        category: input.category,
        reason: input.reason,
        actor: ownerId,
        changedAt: new Date().toISOString(),
      };
      decisions[input.championId] = decision;
      await tx.playerRoleProfile.update({ where: { playerId_role_source_queueId: key }, data: { overrides: decisions } });
      return { decision };
    });
  }
}

// Rebuild oversized caches from raw games at their original cutoff; do not truncate aggregates.
export async function currentWindowProfile(tx:Prisma.TransactionClient,ownerId:string,playerId:string,p:Profile,cache:Map<string,Profile[]>){
 if(p.limit<=matchWindow)return p;
 const key=JSON.stringify([playerId,p.source,p.queueId,p.patch,p.asOf]);
 let profiles=cache.get(key);
 if(!profiles){
  const filters={source:p.source,queueId:p.queueId,patch:p.patch,limit:matchWindow};
  profiles=calculateProfiles(await loadGames(tx,ownerId,playerId,filters,new Date(p.asOf)),filters,p.asOf);
  cache.set(key,profiles);
 }
 return profiles.find(x=>x.role===p.role)!;
}
