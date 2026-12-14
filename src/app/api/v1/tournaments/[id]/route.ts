import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { TournamentService } from "@/modules/tournaments/service";
import { tournamentPatch } from "@/modules/tournaments/contracts";
type Ctx = { params: Promise<{ id: string }> };
export function GET(request: NextRequest, ctx: Ctx) { return api(async () => {
  await requireCoach(request);
  return json(await new TournamentService(getDb()).read(validate(z.uuid(), (await ctx.params).id)));
}); }
export function PATCH(request: NextRequest, ctx: Ctx) { return api(async () => {
  const actor = await requireCoach(request), id = validate(z.uuid(), (await ctx.params).id);
  return json(await new TournamentService(getDb()).change(actor, id, await readMutation(request, tournamentPatch)));
}); }
