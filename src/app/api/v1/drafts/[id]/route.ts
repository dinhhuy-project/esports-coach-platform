import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireResourceCoach as requireCoach } from "@/modules/auth/resource-session";
import { changeDraft } from "@/modules/drafts/contracts";
import { DraftService } from "@/modules/drafts/service";

export function GET(request: NextRequest, ctx: RouteContext<"/api/v1/drafts/[id]">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    return json(await new DraftService(getDb()).read(owner.id, id));
  });
}
export function PATCH(request: NextRequest, ctx: RouteContext<"/api/v1/drafts/[id]">) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const input = await readMutation(request, changeDraft);
    return json(
      await new DraftService(getDb()).change(owner.id, id, input),
      input.command.type === "CLONE" ? 201 : 200,
    );
  });
}
