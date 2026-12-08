import "server-only";
import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import type { playerInput, playerPatch } from "@/modules/teams/contracts";
import { writeResource } from "@/modules/teams/persistence";
import { storedRank } from "@/integrations/riot/contracts";

export const playerFields = { id: true, displayName: true, gameName: true, tagLine: true, platform: true, puuid: true } as const;
export const playerMissing = () => new ApiError(404, "PLAYER_NOT_FOUND", "Không tìm thấy cầu thủ.");
const duplicate = "Tài khoản Riot này đã có trong danh sách cầu thủ.";
type PlayerInput = z.infer<typeof playerInput>;

export function playerMatchSlots(ownerId: string, player: { id: string; puuid: string | null }): Prisma.MatchParticipantWhereInput {
  const direct = { playerId: player.id };
  return player.puuid
    ? { ownerId, OR: [direct, { playerId: null, externalPuuid: player.puuid }] }
    : { ownerId, ...direct };
}

export function listPlayers(ownerId: string) {
  return getDb().player.findMany({ where: { ownerId }, select: playerFields, orderBy: [{ displayName: "asc" }, { id: "asc" }] });
}

export async function readPlayer(ownerId: string, id: string) {
  const player = await getDb().player.findFirst({
    where: { ownerId, id }, select: { ...playerFields, soloRank: true, rosters: {
      where: { ownerId, activeTo: null }, orderBy: { activeFrom: "asc" },
      select: { primaryRole: true, eligibleRoles: true, team: { select: { id: true, name: true, kind: true } } },
    } },
  });
  if (!player) throw playerMissing();
  return { ...player, soloRank: player.soloRank ? storedRank.parse(player.soloRank) : null };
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

export async function insertPlayer(tx: Prisma.TransactionClient, ownerId: string, input: PlayerInput) {
  await lockIdentities(tx, ownerId);
  await ensureIdentityAvailable(tx, ownerId, input);
  return writeResource(() => tx.player.create({ data: { ownerId, ...input }, select: playerFields }), duplicate);
}

export function createPlayer(ownerId: string, data: PlayerInput) {
  return getDb().$transaction((tx) => insertPlayer(tx, ownerId, data));
}

export function updatePlayer(ownerId: string, id: string, data: z.infer<typeof playerPatch>) {
  return getDb().$transaction(async (tx) => {
    await lockIdentities(tx, ownerId);
    await tx.$queryRaw`SELECT id FROM players WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
    const current = await tx.player.findFirst({ where: { id, ownerId }, select: { ...playerFields, soloRank: true } });
    if (!current) throw playerMissing();
    const next = { ...current, ...data };
    if (current.puuid && current.puuid !== next.puuid && (current.soloRank ||
        await tx.matchParticipant.findFirst({ where: playerMatchSlots(ownerId, current), select: { matchId: true } }))) {
      throw new ApiError(409, "ACCOUNT_IN_USE", "Hồ sơ đã đồng bộ. Hãy tạo hồ sơ riêng cho tài khoản Riot khác.");
    }
    if (next.gameName !== current.gameName || next.tagLine !== current.tagLine || next.platform !== current.platform) {
      await ensureIdentityAvailable(tx, ownerId, next, id);
    }
    const [player] = await writeResource(() => tx.player.updateManyAndReturn({ where: { id, ownerId },
      data: { ...data, ...(next.platform !== current.platform && { soloRank: Prisma.DbNull }) }, select: playerFields }), duplicate);
    if (!player) throw playerMissing();
    return player;
  });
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
