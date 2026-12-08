import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { LineupService } from "@/modules/lineups/service";
import { preparationInput } from "@/modules/lineups/contracts";
export function POST(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request),
      service = new LineupService(getDb());
    return json(await service.create(coach.id, await readMutation(request, preparationInput)), 201);
  });
}
