import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { TournamentService } from "@/modules/tournaments/service";
import { tournamentInput } from "@/modules/tournaments/contracts";
export function GET(request: NextRequest) { return api(async () => { await requireCoach(request); return json({ tournaments: await new TournamentService(getDb()).list() }); }); }
export function POST(request: NextRequest) { return api(async () => {
  const actor = await requireCoach(request);
  return json(await new TournamentService(getDb()).create(actor, await readMutation(request, tournamentInput)), 201);
}); }
