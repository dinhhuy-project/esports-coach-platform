import { getDb } from "@/lib/db";
import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, validate } from "@/lib/api";
import { requireCoach } from "./session";
import { resourceOwner } from "./authorization";

// Opt-in only on resource routes. Creating resources still uses the authenticated actor.
export async function requireResourceCoach(request: NextRequest) {
  const actor = await requireCoach(request);
  const parts = request.nextUrl.pathname.split("/").filter(Boolean);
  const type = parts[2];
  const kind = type === "teams" ? "team" : type === "players" ? "player" : type === "preparations" ? "preparation"
    : type === "drafts" ? "draft" : type === "series" ? "series" : type === "lineups" ? "lineup" : "job";
  const id = validate(z.uuid(), parts[kind === "job" ? 4 : 3]);
  const sync = kind === "job" || (kind === "player" && (parts[4] === "riot-profile" || (parts[4] === "profiles" && request.method === "POST")));
  const ownerId = await resourceOwner(actor, kind, id, request.method === "GET" ? "read" : sync ? "sync" : "write");
  if (request.method !== "GET" && ["preparation","draft","series","lineup"].includes(kind)) {
    const db = getDb();
    const preparation = kind === "preparation" ? await db.matchupPreparation.findUnique({where:{id},select:{tournamentId:true}})
      : kind === "draft" ? (await db.draftPlan.findUnique({where:{id},select:{preparation:{select:{tournamentId:true}}}}))?.preparation
      : kind === "series" ? (await db.matchSeries.findUnique({where:{id},select:{preparation:{select:{tournamentId:true}}}}))?.preparation
      : (await db.lineupOption.findUnique({where:{id},select:{preparation:{select:{tournamentId:true}}}}))?.preparation;
    if (!preparation?.tournamentId) throw new ApiError(409,"LEGACY_PREPARATION","Hồ sơ lịch sử chỉ để xem. Tạo hồ sơ mới từ giải và danh sách đã đăng ký.");
  }
  return { ...actor, actorId: actor.id, id: ownerId };
}
