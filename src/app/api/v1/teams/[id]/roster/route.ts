import { addVerifiedMember } from "@/modules/players/verified";
import { resourceOwner } from "@/modules/auth/authorization";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { memberCreateInput, rosterQuery } from "@/modules/teams/contracts";
import { readRoster } from "@/modules/teams/roster";

type Context = RouteContext<"/api/v1/teams/[id]/roster">;

export function GET(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    const query = validate(rosterQuery, Object.fromEntries(request.nextUrl.searchParams));
    return json(await readRoster(coach.id, id, query.historyPage, query.purpose));
  });
}

export function POST(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    const input=await readMutation(request,memberCreateInput);
    // A coach can manage only HOME; missing primary role is rejected before any player write.
    if("playerId" in input && input.primaryRole!==null) await resourceOwner({id:coach.actorId,role:coach.role},"player",input.playerId,"write");
    return json({ member: await addVerifiedMember(coach.id, id, input) }, 201);
  });
}
