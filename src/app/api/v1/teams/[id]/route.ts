import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireCoach } from "@/modules/auth/session";
import { readTeam, renameTeam } from "@/modules/teams/ownership";

type Context = RouteContext<"/api/v1/teams/[id]">;
const rename = z.strictObject({ name: z.string().trim().min(1).max(80).refine((name) => !name.includes("\0")) });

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
    const { name } = await readMutation(request, rename);
    return json({ team: await renameTeam(coach.id, id, name) });
  });
}
