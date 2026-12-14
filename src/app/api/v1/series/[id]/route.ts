import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { SeriesService } from "@/modules/series/service";
export function GET(request: NextRequest, ctx: RouteContext<"/api/v1/series/[id]">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id),
      r = request.nextUrl.searchParams.get("revision");
    return json(
      await new SeriesService(getDb()).read(
        owner.id,
        id,
        r === null ? undefined : validate(z.coerce.number().int().nonnegative().max(2147483647), r),
      ),
    );
  });
}
