import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { LineupService } from "@/modules/lineups/service";
export function GET(request: NextRequest, ctx: RouteContext<"/api/v1/preparations/[id]">) {
  return api(async () => {
    const coach = await requireCoach(request),
      service = new LineupService(getDb());
    const id = validate(z.uuid(), (await ctx.params).id);
    return json(await service.read(coach.id, id));
  });
}
