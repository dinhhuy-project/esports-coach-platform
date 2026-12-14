import { resourceOwner } from "@/modules/auth/authorization";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, api, json, readMutation, validate } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { analyzeInput } from "@/modules/analytics/contracts";
import { ScoutingService } from "@/modules/scouting/service";
type Ctx = RouteContext<"/api/v1/opponents/[id]/scout">;
export function POST(request: NextRequest, ctx: Ctx) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const { preparationId, ...filters } = await readMutation(request, analyzeInput.extend({ preparationId: z.uuid().optional() }));
    const scope = preparationId ? await resourceOwner(owner, "preparation", preparationId, "write") : owner.id;
    if (preparationId && !await getDb().matchupPreparation.findFirst({where:{id:preparationId,ownerId:scope,opponentId:id}})) throw new ApiError(404,"NOT_FOUND","Không tìm thấy cặp đấu.");
    return json(
      await new ScoutingService(getDb()).generate(scope, id, filters, preparationId),
      201,
    );
  });
}
export function GET(request: NextRequest, ctx: Ctx) {
  return api(async () => {
    const owner = await requireCoach(request),
      id = validate(z.uuid(), (await ctx.params).id);
    const report = validate(z.uuid(), request.nextUrl.searchParams.get("report"));
    return json(await new ScoutingService(getDb()).read(await resourceOwner(owner, "report", report, "read"), id, report));
  });
}
