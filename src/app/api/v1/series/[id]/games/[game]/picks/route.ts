import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, validate, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { SeriesService } from "@/modules/series/service";
import { actualInput } from "@/modules/series/contracts";
export function PUT(request: NextRequest, ctx: RouteContext<"/api/v1/series/[id]/games/[game]/picks">) {
  return api(async () => {
    const owner = await requireCoach(request),
      params = await ctx.params,
      id = validate(z.uuid(), params.id),
      game = Number(validate(z.string().regex(/^[1-5]$/), params.game));
    const input = await readMutation(request, actualInput);
    return json(await new SeriesService(getDb()).record(owner.id, id, game, input));
  });
}
