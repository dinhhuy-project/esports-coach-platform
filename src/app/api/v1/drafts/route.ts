import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { newDraft } from "@/modules/drafts/contracts";
import { DraftService } from "@/modules/drafts/service";

export function POST(request: NextRequest) {
  return api(async () => {
    const owner = await requireCoach(request);
    const input = await readMutation(request, newDraft);
    return json(
      await new DraftService(getDb()).create(owner.id, input.preparationId, input.ownSide, input.series),
      201,
    );
  });
}
