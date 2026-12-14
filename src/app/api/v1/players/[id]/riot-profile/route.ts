import { z } from "zod";
import type { NextRequest } from "next/server";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { refreshRiotProfile } from "@/modules/players/riot-profile";

export function POST(request: NextRequest, ctx: RouteContext<"/api/v1/players/[id]/riot-profile">) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await ctx.params).id);
    await readMutation(request, z.strictObject({}));
    await refreshRiotProfile(getDb(), coach.id, id);
    return json({ updated: true });
  });
}
