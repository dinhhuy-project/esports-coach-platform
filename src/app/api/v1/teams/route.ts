import { z } from "zod";
import { getDb } from "@/lib/db";
import { ApiError } from "@/lib/api";
import { forbidden } from "@/modules/auth/authorization";
import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { requireCoach } from "@/modules/auth/session";
import { teamInput } from "@/modules/teams/contracts";
import { directoryTeams, createTeam, createAdminTeam } from "@/modules/teams/ownership";

export function GET(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    return json({ teams: await directoryTeams(coach) });
  });
}

export function POST(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    const {ownerId,...data} = await readMutation(request, teamInput.extend({ownerId:z.uuid().optional()}));
    if (coach.role !== "ADMIN" && (data.kind !== "HOME" || ownerId)) throw forbidden();
    if (ownerId && !await getDb().user.findFirst({where:{id:ownerId,disabled:false},select:{id:true}})) throw new ApiError(404,"ACCOUNT_NOT_FOUND","Không tìm thấy tài khoản hoạt động.");
    return json({ team: await (coach.role==="ADMIN"?createAdminTeam(coach,data,ownerId):createTeam(coach.id,data)) }, 201);
  });
}
