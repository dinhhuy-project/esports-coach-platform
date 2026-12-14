import {resourceOwner} from "@/modules/auth/authorization";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { api,json,validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach } from "@/modules/auth/resource-session";
import { FlexSynergyService } from "@/modules/lineups/flex";
import { filtersInput } from "@/modules/lineups/contracts";
const query=filtersInput.extend({preparationId:z.uuid().optional()});
export function GET(request:NextRequest,ctx:RouteContext<"/api/v1/teams/[id]/synergy/flex">){
  return api(async()=>{
    const actor=await requireResourceCoach(request),id=validate(z.uuid(),(await ctx.params).id);
    const input=validate(query,Object.fromEntries(request.nextUrl.searchParams));
    if(input.preparationId)await resourceOwner({...actor,id:actor.actorId},"preparation",input.preparationId,"read");
    return json(await new FlexSynergyService(getDb()).read(actor.id,id,{source:input.source,patch:input.patch},input.preparationId));
  });
}
