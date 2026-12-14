import { z } from "zod";
import type { NextRequest } from "next/server";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { AnalyticsService } from "@/modules/analytics/service";
import { analyzeInput, overrideInput, profileQuery } from "@/modules/analytics/contracts";

type Context = RouteContext<"/api/v1/players/[id]/profiles">;
async function access(request: NextRequest, ctx: Context) {
  const coach = await requireCoach(request);
  return {
    owner: coach.id,
    id: validate(z.uuid(), (await ctx.params).id),
    service: new AnalyticsService(getDb()),
  };
}
export function GET(request: NextRequest, ctx: Context) {
  return api(async () => {
    const { owner, id, service } = await access(request, ctx);
    const query = validate(profileQuery, Object.fromEntries(request.nextUrl.searchParams));
    return json(await service.read(owner, id, query.source, query.role, query.page, query.queueId));
  });
}
export function POST(request: NextRequest, ctx: Context) {
  return api(async () => {
    const { owner, id, service } = await access(request, ctx);
    return json(await service.refresh(owner, id, await readMutation(request, analyzeInput)));
  });
}
export function PATCH(request: NextRequest, ctx: Context) {
  return api(async () => {
    const { owner, id, service } = await access(request, ctx);
    return json(await service.classify(owner, id, await readMutation(request, overrideInput)));
  });
}
