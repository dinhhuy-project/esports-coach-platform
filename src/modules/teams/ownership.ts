import "server-only";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";

const publicTeam = { id: true, name: true, kind: true, region: true } as const;
const missing = () => new ApiError(404, "TEAM_NOT_FOUND", "Không tìm thấy đội.");

export async function homeTeam(ownerId: string) {
  return getDb().team.findFirst({ where: { ownerId, kind: "HOME" }, select: publicTeam });
}

export async function readTeam(ownerId: string, id: string) {
  const team = await getDb().team.findFirst({ where: { ownerId, id }, select: publicTeam });
  if (!team) throw missing();
  return team;
}

export async function renameTeam(ownerId: string, id: string, name: string) {
  const [team] = await getDb().team.updateManyAndReturn({
    where: { ownerId, id }, data: { name }, select: publicTeam,
  });
  if (!team) throw missing();
  return team;
}
