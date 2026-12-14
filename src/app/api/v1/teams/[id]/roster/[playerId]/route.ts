import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { archiveInput, editMemberInput } from "@/modules/teams/contracts";
import { changeMember } from "@/modules/teams/roster";

type Context = RouteContext<"/api/v1/teams/[id]/roster/[playerId]">;
const ids = z.object({ id: z.uuid(), playerId: z.uuid() });

export function PATCH(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const { id, playerId } = validate(ids, await context.params);
    const { membershipId, ...roles } = await readMutation(request, editMemberInput);
    return json({ member: await changeMember(coach.id, id, playerId, membershipId, roles) });
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const { id, playerId } = validate(ids, await context.params);
    const { membershipId } = await readMutation(request, archiveInput);
    return json({ member: await changeMember(coach.id, id, playerId, membershipId) });
  });
}
