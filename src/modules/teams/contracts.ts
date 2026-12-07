import { z } from "zod";
import { Role, TeamKind } from "@/generated/prisma/enums";

export const roles = Object.values(Role);
export const homeCapacity = 6;
const text = (max: number) => z.string().trim().min(1).max(max).refine((s) => !s.includes("\0"));
const nonempty = (fields: object) => Object.keys(fields).length > 0;

export const teamInput = z.strictObject({ name: text(80), kind: z.enum(TeamKind), region: text(32) });
export const teamPatch = teamInput.omit({ kind: true }).partial().refine(nonempty);
export const playerInput = z.strictObject({
  displayName: text(80), gameName: text(64).refine((s) => !s.includes("#")),
  tagLine: text(32).refine((s) => !s.includes("#")), platform: text(16).toUpperCase(),
  puuid: text(128).nullable().optional(),
});
export const playerPatch = playerInput.partial().refine(nonempty);
const roleFields = { primaryRole: z.enum(Role), eligibleRoles: z.array(z.enum(Role)).min(1).max(roles.length) };
export type RoleSelection = { primaryRole: Role; eligibleRoles: Role[] };
const validRoles = ({ primaryRole, eligibleRoles }: RoleSelection) =>
  eligibleRoles.includes(primaryRole) && new Set(eligibleRoles).size === eligibleRoles.length;

export const roleInput = z.strictObject(roleFields).refine(validRoles);
export const editMemberInput = z.strictObject({ membershipId: z.uuid(), ...roleFields }).refine(validRoles);
export const archiveInput = z.strictObject({ membershipId: z.uuid() });
export const memberInput = z.union([
  z.strictObject({ playerId: z.uuid(), ...roleFields }),
  z.strictObject({ player: playerInput, ...roleFields }),
]).refine(validRoles);
export const rosterQuery = z.strictObject({
  historyPage: z.coerce.number().int().min(1).max(100000).default(1),
  purpose: z.literal("lineup").optional(),
});

export type TeamData = z.infer<typeof teamInput> & { id: string };
export type PlayerData = Omit<z.infer<typeof playerInput>, "puuid"> & { id: string; puuid: string | null };

export function rosterSize(kind: TeamKind, activeCount: number) {
  return { activeCount, meetsHomeSize: kind === "HOME" && activeCount === homeCapacity };
}
