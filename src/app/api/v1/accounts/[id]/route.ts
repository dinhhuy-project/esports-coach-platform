import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { AccountService, accountPatch } from "@/modules/auth/accounts";
export function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) { return api(async () => {
  const actor = await requireCoach(request), id = validate(z.uuid(), (await ctx.params).id);
  return json(await new AccountService(getDb()).change(actor, id, await readMutation(request, accountPatch)));
}); }
