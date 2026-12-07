import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { catalogVersion } from "@/integrations/riot/contracts";

export function GET(request: NextRequest) {
  return api(async () => {
    await requireCoach(request);
    const { q, version } = validate(z.strictObject({ q: z.string().trim().max(80).optional(), version: catalogVersion.optional() }),
      Object.fromEntries(request.nextUrl.searchParams));
    const champions = await getDb().champion.findMany({ where: { catalogVersion: version,
      ...(q && { name: { contains: q, mode: "insensitive" } }) }, orderBy: [{ name: "asc" }, { id: "asc" }] });
    return json({ champions });
  });
}
