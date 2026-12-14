import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { assertLiveAdmin, type Actor } from "@/modules/auth/authorization";

export const assignmentInput=z.strictObject({teamId:z.uuid().nullable(),expectedTeamId:z.uuid().nullable()});
export async function assignTeam(db:PrismaClient,actor:Actor,accountId:string,input:z.infer<typeof assignmentInput>) {
 input=assignmentInput.parse(input);
 try {
  return await db.$transaction(async tx=>{
   await assertLiveAdmin(tx,actor);
   const account=await tx.user.findFirst({where:{id:accountId,...(input.teamId?{role:"USER" as const,disabled:false}:{})},select:{id:true}});
   if(!account)throw new ApiError(422,"ASSIGNMENT_ACCOUNT","Chọn tài khoản HLV đang hoạt động.");
   const current=await tx.team.findUnique({where:{coachId:accountId},select:{id:true}});
   if((current?.id??null)!==input.expectedTeamId)throw new ApiError(409,"ASSIGNMENT_CHANGED","Phân công đã thay đổi. Tải lại danh sách.");
   if(input.teamId){
    const target=await tx.team.findUnique({where:{id:input.teamId},select:{id:true,kind:true,coachId:true}});
    if(!target||target.kind!=="HOME")throw new ApiError(422,"ASSIGNMENT_TEAM","Chọn đội nhà hợp lệ.");
    if(target.coachId&&target.coachId!==accountId)throw new ApiError(409,"TEAM_ASSIGNED","Đội đã có HLV. Bỏ gán tài khoản cũ trước.");
   }
   if(current?.id===input.teamId)return {teamId:input.teamId};
   if(current)await tx.team.update({where:{id:current.id},data:{coachId:null}});
   if(input.teamId)await tx.team.update({where:{id:input.teamId},data:{coachId:accountId}});
   return {teamId:input.teamId};
  });
 }catch(error){
  if(error&&typeof error==="object"&&"code" in error&&error.code==="P2002")throw new ApiError(409,"TEAM_ASSIGNED","Đội hoặc HLV đã được gán. Tải lại danh sách.");
  throw error;
 }
}
