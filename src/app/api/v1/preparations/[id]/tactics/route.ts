import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { getDb } from "@/lib/db";
import { changeInput, revisionQuery } from "@/modules/tactics/contracts";
import { TacticalService } from "@/modules/tactics/service";

export function GET(request: NextRequest, ctx: RouteContext<"/api/v1/preparations/[id]/tactics">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const rev = request.nextUrl.searchParams.get("revision");
    return json(
      await new TacticalService(getDb()).read(
        owner.id,
        id,
        rev === null ? undefined : validate(revisionQuery, rev),
      ),
    );
  });
}
export function PATCH(request: NextRequest, ctx: RouteContext<"/api/v1/preparations/[id]/tactics">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const input = await readMutation(request, changeInput, 16384);
    const plan = await new TacticalService(getDb()).change(owner.id, id, input);
    return json({ revision: plan.revision });
  });
}
