import type { NextRequest } from "next/server";
import { api, json } from "@/lib/api";
import { requireCoach } from "@/modules/auth/session";

export function GET(request: NextRequest) {
  return api(async () => json({ coach: await requireCoach(request) }));
}
