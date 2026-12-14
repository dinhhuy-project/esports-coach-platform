import type {NextRequest} from "next/server";
import {z} from "zod";
import {api,json,readMutation,validate} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireResourceCoach} from "@/modules/auth/resource-session";
import {LineupService} from "@/modules/lineups/service";
import {flexConfirmInput} from "@/modules/lineups/contracts";
export function POST(request:NextRequest,context:RouteContext<"/api/v1/preparations/[id]/lineups/flex/confirm">){
 return api(async()=>{
  const coach=await requireResourceCoach(request),id=validate(z.uuid(),(await context.params).id);
  const input=await readMutation(request,flexConfirmInput);
  return json({confirmation:await new LineupService(getDb()).confirmFlex(coach.id,id,input)});
 });
}
