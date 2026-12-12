import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { RiotClient } from "@/integrations/riot/client";
import { riotProfileSchema, SyncFault } from "@/integrations/riot/contracts";
import { databaseRateGate } from "@/integrations/riot/rate";
import { playerMissing } from "./service";

async function available<T>(read: Promise<T>) {
  try { return await read; } catch (error) {
    if (error instanceof SyncFault && error.code === "RIOT_404") return null;
    throw error;
  }
}

export async function refreshRiotProfile(db: PrismaClient, ownerId: string, id: string,
  source: Pick<RiotClient, "summoner" | "mastery"> = new RiotClient(databaseRateGate(db))) {
  const player = await db.player.findFirst({ where: { id, ownerId }, select: { puuid: true, platform: true, riotProfile: true } });
  if (!player) throw playerMissing();
  const { puuid, platform } = player;
  if (!puuid) throw new ApiError(409, "SYNC_REQUIRED", "Hãy đồng bộ lịch sử Riot để xác minh tài khoản trước.");
  const previous = riotProfileSchema.safeParse(player.riotProfile);
  if (previous.success && previous.data.profileIconId !== undefined && previous.data.mastery !== null && Date.now() - Date.parse(previous.data.fetchedAt) < 900000) return;
  const fetchedAt = new Date().toISOString();
  try {
    const summoner = await available(source.summoner(platform, puuid));
    const mastery = await available(source.mastery(platform, puuid));
    const snapshot = riotProfileSchema.parse({ fetchedAt, summonerLevel: summoner?.summonerLevel ?? null, profileIconId: summoner?.profileIconId ?? null, mastery });
    // Do not replace a newer snapshot or follow a player across a platform change.
    const saved = await db.$executeRaw`UPDATE players SET riot_profile=${JSON.stringify(snapshot)}::jsonb
      WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid AND puuid=${puuid} AND platform=${platform}
      AND (riot_profile IS NULL OR riot_profile->>'fetchedAt' <= ${fetchedAt})`;
    if (!saved && !await db.player.count({ where: { id, ownerId, platform, puuid } }))
      throw new ApiError(409, "IDENTITY_CHANGED", "Định danh Riot đã thay đổi.");
  } catch (error) {
    if (!(error instanceof SyncFault)) throw error;
    const wait = error.retryMs ? " Thử lại sau " + Math.ceil(error.retryMs / 1000) + " giây." : "";
    throw new ApiError(error.code === "RIOT_429" || error.code === "RATE_WAIT" ? 429 : 503,
      error.code, "Chưa thể cập nhật hồ sơ từ Riot (" + error.code + ")." + wait);
  }
}
