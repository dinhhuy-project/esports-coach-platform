import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { getDb } from "@/lib/db";
import { generateInput } from "@/modules/tactics/contracts";
import { TacticalService } from "@/modules/tactics/service";

export function POST(request: NextRequest, ctx: RouteContext<"/api/v1/preparations/[id]/generate">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const input = await readMutation(request, generateInput);
    const plan = await new TacticalService(getDb()).generate(owner.id, id, input.expectedRevision);
    return json({ revision: plan.revision }, 201);
  });
}
