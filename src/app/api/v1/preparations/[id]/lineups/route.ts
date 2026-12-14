import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { LineupService } from "@/modules/lineups/service";
import { generationInput } from "@/modules/lineups/contracts";
export function POST(request: NextRequest, ctx: RouteContext<"/api/v1/preparations/[id]/lineups">) {
  return api(async () => {
    const coach = await requireCoach(request),
      service = new LineupService(getDb());
    const id = validate(z.uuid(), (await ctx.params).id);
    return json(await service.generate(coach.id, id, await readMutation(request, generationInput)));
  });
}
