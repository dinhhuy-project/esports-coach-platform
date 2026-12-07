import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { SyncFault } from "@/integrations/riot/contracts";
import { RiotClient } from "@/integrations/riot/client";
import { databaseRateGate } from "@/integrations/riot/rate";
import { saveCatalog } from "@/modules/sync/matches";

export function POST(request: NextRequest) {
  return api(async () => {
    await requireCoach(request);
    await readMutation(request, z.strictObject({}));
    const db = getDb();
    try { return json(await saveCatalog(db, new RiotClient(databaseRateGate(db)))); }
    catch (error) {
      if (error instanceof SyncFault) throw new ApiError(503, error.code, "Chưa thể cập nhật danh mục Data Dragon.");
      throw error;
    }
  });
}
