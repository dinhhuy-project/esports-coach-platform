import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { SyncService } from "@/modules/sync/service";

export function GET(request: NextRequest, ctx: RouteContext<"/api/v1/sync/jobs/[id]">) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await ctx.params).id);
    return json({ job: await new SyncService(getDb()).read(coach.id, id) });
  });
}
