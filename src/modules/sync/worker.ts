import {boundedMatchWindow} from "@/config/match-window";
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { SyncService } from "./service";
import { AnalyticsService } from "@/modules/analytics/service";

// Scheduling only: SyncService owns atomic claims, fencing and retry policy.
export async function runNextBatch(db: PrismaClient, service = new SyncService(db), now = new Date(), ownerId?: string) {
  const job = await db.syncJob.findFirst({
    where: { ...(ownerId ? { ownerId } : {}), OR: [
      { status: "PENDING" },
      { status: "PAUSED", OR: [{ retryAt: null }, { retryAt: { lte: now } }] },
      { status: "RUNNING", OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
    ] },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    select: { id: true, ownerId: true },
  });
  if (!job) return null;
  try {
    const result = await service.run(job.ownerId, job.id);
    let analytics: "NOT_DUE" | "SAVED" | "FAILED" = "NOT_DUE";
    if (result.status === "COMPLETED" || result.status === "PARTIAL") {
      try {
        await new AnalyticsService(db).refresh(job.ownerId, result.playerId,
          { source: "RIOT", queueId: result.queueId, patch: null, limit: boundedMatchWindow(result.requestedCount) });
        analytics = "SAVED";
      } catch { analytics = "FAILED"; }
    }
    return { status: result.status, errorCode: result.errorCode, analytics };
  } catch (error) {
    if (error instanceof ApiError && [404, 409].includes(error.status)) return null;
    throw error;
  }
}
