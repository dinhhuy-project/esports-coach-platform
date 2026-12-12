import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { playerPatch, type playerInput } from "@/modules/teams/contracts";
import { writeResource } from "@/modules/teams/persistence";
import { riotProfileSchema, storedRank } from "@/integrations/riot/contracts";

export const playerFields = { id: true, displayName: true, gameName: true, tagLine: true, platform: true, puuid: true } as const;
export const playerMissing = () => new ApiError(404, "PLAYER_NOT_FOUND", "Không tìm thấy cầu thủ.");
const duplicate = "Tài khoản Riot này đã có trong danh sách cầu thủ.";
type PlayerInput = z.infer<typeof playerInput>;
// Trusted server-side enrichment only; HTTP schemas never accept these snapshots.
export type PlayerSnapshot = Pick<Prisma.PlayerUncheckedCreateInput, "riotProfile" | "soloRank" | "flexRank">;

export function playerMatchSlots(ownerId: string, player: { id: string; puuid: string | null }): Prisma.MatchParticipantWhereInput {
  const direct = { playerId: player.id };
  return player.puuid
    ? { ownerId, OR: [direct, { playerId: null, externalPuuid: player.puuid }] }
    : { ownerId, ...direct };
}

// undefined preserves the full owner directory for existing API/roster callers.
// null means no active membership; historical memberships do not exclude a player.
export function listPlayers(ownerId: string, teamId?: string | null) {
  const membership = { ownerId, activeTo: null };
  const rosters = teamId === undefined ? {} : {
    rosters: teamId === null ? { none: membership } : { some: { ...membership, teamId } },
  };
  return getDb().player.findMany({ where: { ownerId, ...rosters }, select: playerFields, orderBy: [{ displayName: "asc" }, { id: "asc" }] });
}

export async function readPlayer(ownerId: string, id: string) {
  const player = await getDb().player.findFirst({
    where: { ownerId, id }, select: { ...playerFields, soloRank: true, flexRank: true, riotProfile: true, rosters: {
      where: { ownerId, activeTo: null }, orderBy: { activeFrom: "asc" },
      select: { primaryRole: true, eligibleRoles: true, team: { select: { id: true, name: true, kind: true } } },
    } },
  });
  if (!player) throw playerMissing();
  const account = player.riotProfile ? riotProfileSchema.parse(player.riotProfile) : null;
  const ids = account?.mastery?.map((c) => c.championId) ?? [];
  const champions = ids.length ? await getDb().champion.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const riotProfile = account && { ...account, mastery: account.mastery?.map((c) => ({
    ...c, name: champions.find((champ) => champ.id === c.championId)?.name ?? ("Tướng #" + c.championId),
  })) ?? null };
  return { ...player, riotProfile, flexRank: player.flexRank ? storedRank.parse(player.flexRank) : null, soloRank: player.soloRank ? storedRank.parse(player.soloRank) : null };
}

// The workspace lock also serializes Riot IDs that do not have a PUUID yet.
async function lockIdentities(tx: Prisma.TransactionClient, ownerId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${ownerId}::uuid FOR NO KEY UPDATE`;
}

async function ensureIdentityAvailable(tx: Prisma.TransactionClient, ownerId: string, identity: PlayerInput, except?: string) {
  const existing = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM players WHERE owner_id = ${ownerId}::uuid AND id IS DISTINCT FROM ${except ?? null}::uuid
    AND lower(game_name) = lower(${identity.gameName}) AND lower(tag_line) = lower(${identity.tagLine})
    AND lower(platform) = lower(${identity.platform}) LIMIT 1
  `;
  if (existing.length) throw new ApiError(409, "DUPLICATE", duplicate);
}

export async function insertPlayer(tx: Prisma.TransactionClient, ownerId: string, input: PlayerInput, snapshot: PlayerSnapshot = {}) {
  await lockIdentities(tx, ownerId);
  await ensureIdentityAvailable(tx, ownerId, input);
  return writeResource(() => tx.player.create({ data: { ownerId, ...input, ...snapshot }, select: playerFields }), duplicate);
}

// Persistence primitive for trusted imports/fixtures; public creation uses verified.ts.
export function createPlayer(ownerId: string, data: PlayerInput, snapshot: PlayerSnapshot = {}) {
  return getDb().$transaction((tx) => insertPlayer(tx, ownerId, data, snapshot));
}

export async function updatePlayer(ownerId: string, id: string, data: z.infer<typeof playerPatch>) {
  const patch = validate(playerPatch, data);
  const [player] = await getDb().player.updateManyAndReturn({
    where: { id, ownerId }, data: patch, select: playerFields,
  });
  if (!player) throw playerMissing();
  return player;
}

export async function deletePlayer(ownerId: string, id: string) {
  return writeResource(() => getDb().$transaction(async (tx) => {
    const [player] = await tx.$queryRaw<{ id: string; puuid: string | null }[]>`
      SELECT id, puuid FROM players WHERE owner_id=${ownerId}::uuid AND id=${id}::uuid FOR UPDATE`;
    if (!player) throw playerMissing();
    if (await tx.matchParticipant.findFirst({ where: playerMatchSlots(ownerId, player), select: { matchId: true } }))
      throw new ApiError(409, "RESOURCE_IN_USE", "Cầu thủ đã có lịch sử trận. Hãy giữ lại hồ sơ.");
    await tx.player.delete({ where: { ownerId, id } });
  }), duplicate);
}
