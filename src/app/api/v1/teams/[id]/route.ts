import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { teamPatch } from "@/modules/teams/contracts";
import { readTeam, updateTeam, deleteTeam } from "@/modules/teams/ownership";

type Context = RouteContext<"/api/v1/teams/[id]">;

export function GET(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    return json({ team: await readTeam(coach.id, id) });
  });
}

export function PATCH(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    const data = await readMutation(request, teamPatch);
    return json({ team: await updateTeam(coach.id, id, data) });
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    await readMutation(request, z.strictObject({}));
    await deleteTeam(coach.id, id);
    return json({ deleted: true });
  });
}
