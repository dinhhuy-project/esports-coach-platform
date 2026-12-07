import "server-only";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import type { z } from "zod";
import type { teamInput, teamPatch } from "./contracts";
import { writeResource } from "./persistence";

const publicTeam = { id: true, name: true, kind: true, region: true } as const;
export const teamMissing = () => new ApiError(404, "TEAM_NOT_FOUND", "Không tìm thấy đội.");
const duplicate = "HLV đã có một đội nhà.";

export function listTeams(ownerId: string) {
  return getDb().team.findMany({ where: { ownerId }, orderBy: [{ kind: "asc" }, { name: "asc" }, { id: "asc" }], select: publicTeam });
}

export function createTeam(ownerId: string, data: z.infer<typeof teamInput>) {
  return writeResource(() => getDb().team.create({ data: { ownerId, ...data }, select: publicTeam }), duplicate);
}

export async function homeTeam(ownerId: string) {
  return getDb().team.findFirst({ where: { ownerId, kind: "HOME" }, select: publicTeam });
}

export async function readTeam(ownerId: string, id: string) {
  const team = await getDb().team.findFirst({ where: { ownerId, id }, select: publicTeam });
  if (!team) throw teamMissing();
  return team;
}

export async function updateTeam(ownerId: string, id: string, data: z.infer<typeof teamPatch>) {
  const [team] = await getDb().team.updateManyAndReturn({
    where: { ownerId, id }, data, select: publicTeam,
  });
  if (!team) throw teamMissing();
  return team;
}

export async function deleteTeam(ownerId: string, id: string) {
  const { count } = await writeResource(() => getDb().team.deleteMany({ where: { ownerId, id } }), duplicate);
  if (!count) throw teamMissing();
}
