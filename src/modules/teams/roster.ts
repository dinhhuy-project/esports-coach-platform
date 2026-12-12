import "server-only";
import type { z } from "zod";
import type { Prisma, TeamKind } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { insertPlayer, playerFields, playerMissing, type PlayerSnapshot } from "@/modules/players/service";
import { homeCapacity, rosterSize, type memberInput, type RoleSelection } from "./contracts";
import { teamMissing } from "./ownership";

const membershipFields = {
  id: true, primaryRole: true, eligibleRoles: true, activeFrom: true, activeTo: true,
  player: { select: playerFields },
} as const;
const historyLimit = 20;

async function lockTeam(tx: Prisma.TransactionClient, ownerId: string, teamId: string) {
  const [team] = await tx.$queryRaw<{ kind: TeamKind }[]>`
    SELECT kind FROM teams WHERE id = ${teamId}::uuid AND owner_id = ${ownerId}::uuid FOR UPDATE
  `;
  if (!team) throw teamMissing();
  return team;
}

// Read the DB clock after acquiring the lock, including transactions that waited.
async function changeTime(tx: Prisma.TransactionClient) {
  const [row] = await tx.$queryRaw<{ at: Date }[]>`SELECT clock_timestamp()::timestamptz(3) AS at`;
  return row.at;
}

export async function readRoster(ownerId: string, teamId: string, historyPage = 1, purpose?: "lineup") {
  return getDb().$transaction(async (tx) => {
    const team = await tx.team.findFirst({ where: { ownerId, id: teamId },
      select: { id: true, kind: true, name: true, region: true } });
    if (!team) throw teamMissing();
    const where = { ownerId, teamId };
    const active = await tx.teamRoster.findMany({ where: { ...where, activeTo: null },
      select: membershipFields, orderBy: [{ homeSlot: "asc" }, { activeFrom: "asc" }, { id: "asc" }] });
    const size = rosterSize(team.kind, active.length);
    if (purpose === "lineup" && !size.meetsHomeSize) {
      throw new ApiError(409, "HOME_ROSTER_SIZE", "Cần đúng sáu cầu thủ đang hoạt động trong đội nhà.");
    }
    const previous = await tx.teamRoster.findMany({ where: { ...where, activeTo: { not: null } },
      orderBy: [{ activeTo: "desc" }, { id: "asc" }], select: membershipFields,
      skip: (historyPage - 1) * historyLimit, take: historyLimit + 1 });
    return { team, active, ...size, history: previous.slice(0, historyLimit), hasMoreHistory: previous.length > historyLimit };
  }, { isolationLevel: "RepeatableRead" });
}

export function addMember(ownerId: string, teamId: string, input: z.infer<typeof memberInput>, snapshot: PlayerSnapshot = {}) {
  return getDb().$transaction(async (tx) => {
    const team = await lockTeam(tx, ownerId, teamId);
    if (team.kind === "HOME" && !input.primaryRole) throw new ApiError(422, "ROLE_REQUIRED", "Đội nhà cần vai trò chính.");
    // Protect the player from concurrent deletion until the membership FK is written.
    let playerId: string;
    if ("playerId" in input) {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM players WHERE id = ${input.playerId}::uuid AND owner_id = ${ownerId}::uuid FOR KEY SHARE
      `;
      if (!rows.length) throw playerMissing();
      playerId = input.playerId;
    } else {
      playerId = (await insertPlayer(tx, ownerId, input.player, snapshot)).id;
    }
    const where = { ownerId, teamId, activeTo: null };
    if (await tx.teamRoster.findFirst({ where: { ...where, playerId }, select: { id: true } })) {
      throw new ApiError(409, "ALREADY_ACTIVE", "Cầu thủ đang có mặt trong đội.");
    }
    let homeSlot: number | null = null;
    if (team.kind === "HOME") {
      const occupied = await tx.teamRoster.findMany({ where, select: { homeSlot: true } });
      const slots = new Set(occupied.map((row) => row.homeSlot));
      for (let i = 1; i <= homeCapacity; i++) {
        if (!slots.has(i)) { homeSlot = i; break; }
      }
      if (homeSlot === null) throw new ApiError(409, "HOME_ROSTER_FULL", "Đội nhà đã đủ sáu cầu thủ.");
    }
    return tx.teamRoster.create({ data: { ownerId, teamId, teamKind: team.kind, playerId,
      primaryRole: input.primaryRole, eligibleRoles: input.eligibleRoles, homeSlot, activeFrom: await changeTime(tx) },
      select: membershipFields });
  });
}

export function changeMember(ownerId: string, teamId: string, playerId: string, membershipId: string, roles?: RoleSelection) {
  return getDb().$transaction(async (tx) => {
    const team = await lockTeam(tx, ownerId, teamId);
    if (team.kind === "HOME" && roles && !roles.primaryRole) throw new ApiError(422, "ROLE_REQUIRED", "Đội nhà cần vai trò chính.");
    const where = { ownerId, teamId, playerId, activeTo: null };
    const current = await tx.teamRoster.findFirst({ where, select: { ...membershipFields, homeSlot: true, teamKind: true } });
    if (!current) throw new ApiError(404, "MEMBER_NOT_FOUND", "Không tìm thấy cầu thủ đang hoạt động trong đội.");
    if (current.id !== membershipId) throw new ApiError(409, "STALE_MEMBERSHIP", "Danh sách đã thay đổi. Hãy tải lại trang.");
    if (roles && current.primaryRole === roles.primaryRole &&
        current.eligibleRoles.length === roles.eligibleRoles.length && roles.eligibleRoles.every((role) => current.eligibleRoles.includes(role))) {
      return tx.teamRoster.findUniqueOrThrow({ where: { id: current.id, ownerId }, select: membershipFields });
    }
    const at = await changeTime(tx);
    const archived = await tx.teamRoster.update({ where: { id: current.id, ownerId }, data: { activeTo: at }, select: membershipFields });
    if (!roles) return archived;
    return tx.teamRoster.create({ data: { ownerId, teamId, playerId, teamKind: current.teamKind,
      homeSlot: current.homeSlot, activeFrom: at, ...roles }, select: membershipFields });
  });
}
