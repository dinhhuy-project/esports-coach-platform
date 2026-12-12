import "server-only";
import { getDb } from "@/lib/db";
import { playerMatchSlots, playerMissing } from "@/modules/players/service";
import { soloQueue, type HistoryQueue } from "@/integrations/riot/contracts";

export async function matchHistory(ownerId: string, playerId: string, page: number, pageSize = 10, queueId: HistoryQueue = soloQueue) {
  const db = getDb();
  const player = await db.player.findFirst({ where: { ownerId, id: playerId }, select: { id: true, puuid: true } });
  if (!player) throw playerMissing();
  const rows = await db.matchParticipant.findMany({ where: { ...playerMatchSlots(ownerId, player), match: { source: "RIOT", queueId } },
    orderBy: [{ match: { playedAt: "desc" } }, { matchId: "asc" }], skip: (page - 1) * pageSize, take: pageSize + 1,
    select: { side: true, role: true, champion: { select: { id: true, name: true } },
      match: { select: { externalMatchId: true, patch: true, playedAt: true, durationSeconds: true, queueId: true,
        source: true, timeline: { select: { status: true, fetchedAt: true } } } } } });
  return { matches: rows.slice(0, pageSize), hasMore: rows.length > pageSize, page };
}
