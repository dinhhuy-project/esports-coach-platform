import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { analyzeInput } from "@/modules/analytics/contracts";
import { ScoutingService } from "@/modules/scouting/service";
type Ctx = RouteContext<"/api/v1/opponents/[id]/scout">;
export function POST(request: NextRequest, ctx: Ctx) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    return json(
      await new ScoutingService(getDb()).generate(owner.id, id, await readMutation(request, analyzeInput)),
      201,
    );
  });
}
export function GET(request: NextRequest, ctx: Ctx) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const report = validate(z.uuid(), request.nextUrl.searchParams.get("report"));
    return json(await new ScoutingService(getDb()).read(owner.id, id, report));
  });
}
