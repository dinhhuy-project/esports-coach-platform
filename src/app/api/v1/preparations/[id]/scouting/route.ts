import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { ScoutingService } from "@/modules/scouting/service";
export function POST(request: NextRequest, ctx: RouteContext<"/api/v1/preparations/[id]/scouting">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const { reportId } = await readMutation(request, z.strictObject({ reportId: z.uuid() }));
    return json(await new ScoutingService(getDb()).attach(owner.id, id, reportId));
  });
}
