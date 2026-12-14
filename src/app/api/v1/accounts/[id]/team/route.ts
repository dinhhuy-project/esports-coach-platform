import type { NextRequest } from "next/server";
import { z } from "zod";
import { api,json,readMutation,validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { assignTeam,assignmentInput } from "@/modules/teams/assignment";
export function PUT(request:NextRequest,context:RouteContext<"/api/v1/accounts/[id]/team">){
 return api(async()=>{
  const actor=await requireCoach(request),id=validate(z.uuid(),(await context.params).id);
  return json(await assignTeam(getDb(),actor,id,await readMutation(request,assignmentInput)));
 });
}
