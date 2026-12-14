import { getDb } from "@/lib/db";
import { createVerifiedPlayer } from "@/modules/players/verified";
import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { requireCoach } from "@/modules/auth/session";
import { playerCreateInput } from "@/modules/teams/contracts";
import { playerFields } from "@/modules/players/service";

export function GET(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    return json({ players: coach.role === "ADMIN" ? await getDb().player.findMany({select:playerFields,orderBy:[{displayName:"asc"},{id:"asc"}]}) : await getDb().player.findMany({where:{OR:[{ownerId:coach.id,rosters:{none:{activeTo:null}}},{rosters:{some:{activeTo:null,team:{coachId:coach.id}}}}]},select:playerFields,orderBy:[{displayName:"asc"},{id:"asc"}]}) });
  });
}

export function POST(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    const data = await readMutation(request, playerCreateInput);
    return json({ player: await createVerifiedPlayer(coach.id, data) }, 201);
  });
}
