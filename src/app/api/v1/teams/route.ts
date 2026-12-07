import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { requireCoach } from "@/modules/auth/session";
import { teamInput } from "@/modules/teams/contracts";
import { listTeams, createTeam } from "@/modules/teams/ownership";

export function GET(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    return json({ teams: await listTeams(coach.id) });
  });
}

export function POST(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    const data = await readMutation(request, teamInput);
    return json({ team: await createTeam(coach.id, data) }, 201);
  });
}
