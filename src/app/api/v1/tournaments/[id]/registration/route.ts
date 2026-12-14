import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { TournamentService } from "@/modules/tournaments/service";
import { registrationInput } from "@/modules/tournaments/contracts";
export function PUT(request: NextRequest, ctx: { params: Promise<{ id: string }> }) { return api(async () => {
  const actor = await requireCoach(request), id = validate(z.uuid(), (await ctx.params).id);
  return json(await new TournamentService(getDb()).register(actor, id, await readMutation(request, registrationInput)));
}); }
