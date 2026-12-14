import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { playerPatch } from "@/modules/teams/contracts";
import { readPlayer, updatePlayer, deletePlayer } from "@/modules/players/service";

type Context = RouteContext<"/api/v1/players/[id]">;

export function GET(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    return json({ player: await readPlayer(coach.id, id) });
  });
}

export function PATCH(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    const data = await readMutation(request, playerPatch);
    return json({ player: await updatePlayer(coach.id, id, data) });
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await context.params).id);
    await readMutation(request, z.strictObject({}));
    await deletePlayer(coach.id, id);
    return json({ deleted: true });
  });
}
