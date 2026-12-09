import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { createSeriesSchema } from "@/modules/series/contracts";
import { SeriesService } from "@/modules/series/service";
export function POST(request: NextRequest) {
  return api(async () => {
    const { id } = await requireCoach(request),
      input = await readMutation(request, createSeriesSchema);
    return json(await new SeriesService(getDb()).create(id, input.preparationId, input.bestOf), 201);
  });
}
