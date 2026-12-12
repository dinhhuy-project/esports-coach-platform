import { createVerifiedPlayer } from "@/modules/players/verified";
import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { requireCoach } from "@/modules/auth/session";
import { playerInput } from "@/modules/teams/contracts";
import { listPlayers } from "@/modules/players/service";

export function GET(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    return json({ players: await listPlayers(coach.id) });
  });
}

export function POST(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    const data = await readMutation(request, playerInput);
    return json({ player: await createVerifiedPlayer(coach.id, data) }, 201);
  });
}
