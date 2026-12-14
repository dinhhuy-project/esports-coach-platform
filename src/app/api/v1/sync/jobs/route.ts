import { resourceOwner } from "@/modules/auth/authorization";
import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { createInput } from "@/modules/sync/checkpoint";
import { SyncService } from "@/modules/sync/service";

export function POST(request: NextRequest) {
  return api(async () => {
    const coach = await requireCoach(request);
    const input = await readMutation(request, createInput);
    return json({ job: await new SyncService(getDb()).create(await resourceOwner(coach, "player", input.playerId, "sync"), input.playerId, input.count, input.queueId) }, 200);
  });
}
