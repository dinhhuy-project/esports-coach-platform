import "server-only";
import { getDb } from "@/lib/db";
import { playerMissing } from "@/modules/players/service";
import { soloQueue } from "@/integrations/riot/contracts";

export async function matchHistory(ownerId: string, playerId: string, page: number, pageSize = 10) {
  const db = getDb();
  if (!await db.player.findFirst({ where: { ownerId, id: playerId }, select: { id: true } })) throw playerMissing();
  const rows = await db.matchParticipant.findMany({ where: { ownerId, playerId, match: { source: "RIOT", queueId: soloQueue } },
    orderBy: [{ match: { playedAt: "desc" } }, { matchId: "asc" }], skip: (page - 1) * pageSize, take: pageSize + 1,
    select: { side: true, role: true, champion: { select: { id: true, name: true } },
      match: { select: { externalMatchId: true, patch: true, playedAt: true, durationSeconds: true, queueId: true,
        source: true, timeline: { select: { status: true, fetchedAt: true } } } } } });
  return { matches: rows.slice(0, pageSize), hasMore: rows.length > pageSize, page };
}
