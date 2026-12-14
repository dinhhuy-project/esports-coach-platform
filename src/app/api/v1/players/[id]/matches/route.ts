import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { rankedQueueQuery } from "@/modules/analytics/contracts";
import { matchHistory } from "@/modules/sync/history";

export function GET(request: NextRequest, ctx: RouteContext<"/api/v1/players/[id]/matches">) {
  return api(async () => {
    const coach = await requireCoach(request);
    const id = validate(z.uuid(), (await ctx.params).id);
    const page = validate(z.coerce.number().int().min(1).max(100000), request.nextUrl.searchParams.get("page") ?? 1);
    const queue = validate(rankedQueueQuery, request.nextUrl.searchParams.get("queueId") ?? undefined);
    return json(await matchHistory(coach.id, id, page, 10, queue));
  });
}
