import "server-only";
import type { z } from "zod";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { RiotClient } from "@/integrations/riot/client";
import { databaseRateGate } from "@/integrations/riot/rate";
import { routing, storedRank, riotProfileSchema, SyncFault } from "@/integrations/riot/contracts";
import type { playerInput, memberInput } from "@/modules/teams/contracts";
import { readTeam } from "@/modules/teams/ownership";
import { addMember } from "@/modules/teams/roster";
import { createPlayer } from "./service";

type Input = z.infer<typeof playerInput>;
export type IdentitySource = Pick<RiotClient, "account" | "summoner" | "rank">;

async function verified(input: Input, source: IdentitySource) {
  try {
    routing(input.platform);
    let identity;
    try { identity = await source.account(input.platform, input.gameName, input.tagLine); }
    catch (error) {
      if (error instanceof SyncFault && error.code === "RIOT_404")
        throw new ApiError(422, "RIOT_ACCOUNT_NOT_FOUND", "Không tìm thấy Riot ID. Hãy kiểm tra Game name và Tag line.");
      throw error;
    }
    if (input.puuid && input.puuid !== identity.puuid)
      throw new ApiError(422, "RIOT_IDENTITY_MISMATCH", "PUUID không khớp tài khoản Riot đã xác minh.");
    let summoner;
    try { summoner = await source.summoner(input.platform, identity.puuid); }
    catch (error) {
      if (error instanceof SyncFault && error.code === "RIOT_404")
        throw new ApiError(422, "RIOT_PLATFORM_NOT_FOUND", "Tài khoản chưa có hồ sơ LoL PC ở máy chủ đã chọn.");
      throw error;
    }
    if (summoner.profileIconId === undefined) throw new SyncFault("INVALID_UPSTREAM_DATA");
    const entries = await source.rank(input.platform, identity.puuid);
    const fetchedAt = new Date().toISOString();
    const rank = (queueType: string) => storedRank.parse({
      fetchedAt, platform: input.platform, entry: entries.find((entry) => entry.queueType === queueType) ?? null,
    });
    return {
      input: { ...input, puuid: identity.puuid },
      snapshot: {
        riotProfile: riotProfileSchema.parse({ fetchedAt, summonerLevel: summoner.summonerLevel,
          profileIconId: summoner.profileIconId, mastery: null }),
        soloRank: rank("RANKED_SOLO_5x5"), flexRank: rank("RANKED_FLEX_SR"),
      },
    };
  } catch (error) {
    if (!(error instanceof SyncFault)) throw error;
    if (error.code === "UNSUPPORTED_PLATFORM")
      throw new ApiError(422, error.code, "Máy chủ LoL PC này chưa được hỗ trợ.");
    if (error.code === "RIOT_KEY_MISSING")
      throw new ApiError(503, error.code, "Chưa cấu hình Riot API key, chưa thể xác minh tài khoản.");
    const throttled = error.code === "RIOT_429" || error.code === "RATE_WAIT";
    const wait = error.retryMs ? " Thử lại sau " + Math.ceil(error.retryMs / 1000) + " giây." : "";
    throw new ApiError(throttled ? 429 : 503, error.code, "Chưa thể xác minh tài khoản với Riot." + wait);
  }
}

const liveSource = () => new RiotClient(databaseRateGate(getDb()));

export async function createVerifiedPlayer(ownerId: string, input: Input, source: IdentitySource = liveSource()) {
  // Fetch before opening a DB transaction; no player exists if upstream fails.
  const result = await verified(input, source);
  return createPlayer(ownerId, result.input, result.snapshot);
}

export async function addVerifiedMember(ownerId: string, teamId: string, input: z.infer<typeof memberInput>,
  source?: IdentitySource) {
  // Reject foreign team IDs before using Riot quota. addMember rechecks under lock.
  await readTeam(ownerId, teamId);
  if ("playerId" in input) return addMember(ownerId, teamId, input);
  const result = await verified(input.player, source ?? liveSource());
  return addMember(ownerId, teamId, { ...input, player: result.input }, result.snapshot);
}
