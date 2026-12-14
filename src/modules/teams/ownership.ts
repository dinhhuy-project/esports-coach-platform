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
  return getDb().team.findFirst({ where: { coachId: ownerId, kind: "HOME" }, select: publicTeam });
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

export function directoryTeams(actor: { id: string; role: "ADMIN" | "USER" }) {
  return getDb().team.findMany({ where: actor.role === "ADMIN" ? {} : { OR: [{ kind: "HOME" }, { ownerId: actor.id }, { registrations: { some: {} } }] },
    orderBy: [{ kind: "asc" }, { name: "asc" }, { id: "asc" }], select: { ...publicTeam, ownerId: true, coachId:true } });
}

export async function createAdminTeam(actor:import("@/modules/auth/authorization").Actor,data:z.infer<typeof teamInput>,coachId?:string){
 const {assertLiveAdmin}=await import("@/modules/auth/authorization");
 return writeResource(()=>getDb().$transaction(async tx=>{
  await assertLiveAdmin(tx,actor);
  if(coachId&&!await tx.user.findFirst({where:{id:coachId,role:"USER",disabled:false},select:{id:true}}))throw new ApiError(422,"ASSIGNMENT_ACCOUNT","Chọn tài khoản HLV đang hoạt động.");
  if(coachId&&data.kind!=="HOME")throw new ApiError(422,"ASSIGNMENT_TEAM","Chỉ gán HLV cho đội nhà.");
  return tx.team.create({data:{...data,ownerId:coachId??actor.id,coachId:coachId??null},select:publicTeam});
 }),duplicate);
}
