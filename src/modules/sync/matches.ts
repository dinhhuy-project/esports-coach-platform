import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { SyncSource } from "@/integrations/riot/client";
import { SyncFault, type ImportedMatch, type normalizeTimeline } from "@/integrations/riot/contracts";

export async function saveCatalog(db: PrismaClient, source: SyncSource) {
  const rows = await source.catalog();
  // A late response for an older patch must not roll back a concurrent catalog refresh.
  await db.$executeRaw`
    INSERT INTO champions (id,slug,name,catalog_version)
    SELECT id,slug,name,version FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      AS c(id int,slug text,name text,version text) ORDER BY id
    ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug,name=EXCLUDED.name,catalog_version=EXCLUDED.catalog_version
    WHERE CASE WHEN champions.catalog_version ~ '^[0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,8}$'
      THEN string_to_array(champions.catalog_version,'.')::int[] <= string_to_array(EXCLUDED.catalog_version,'.')::int[]
      ELSE true END
  `;
  return { catalogVersion: rows[0].version, count: rows.length };
}

export async function persistMatch(tx: Prisma.TransactionClient, ownerId: string, match: ImportedMatch,
  timeline: ReturnType<typeof normalizeTimeline> | null) {
  const { participants, ...summary } = match;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ownerId + ":" + summary.externalMatchId}, 0))`;
  const where = { ownerId_externalMatchId: { ownerId, externalMatchId: summary.externalMatchId } };
  const previous = await tx.match.findUnique({ where, select: { source: true } });
  if (previous && previous.source !== "RIOT") throw new SyncFault("MATCH_SOURCE_CONFLICT");
  const record = await tx.match.upsert({ where, create: { ...summary, ownerId, source: "RIOT" }, update: summary, select: { id: true } });
  const players = await tx.player.findMany({ where: { ownerId, puuid: { in: participants.map((p) => p.externalPuuid) } },
    select: { id: true, puuid: true } });
  const linked = new Map(players.map((p) => [p.puuid, p.id]));
  const champions = new Set(participants.map((p) => p.championId));
  if (await tx.champion.count({ where: { id: { in: [...champions] } } }) !== champions.size) throw new SyncFault("UNKNOWN_CHAMPION");
  for (const p of participants) {
    const data = { ...p, ownerId, matchId: record.id, playerId: linked.get(p.externalPuuid) ?? null };
    await tx.matchParticipant.upsert({ where: { matchId_participantSlot: { matchId: record.id, participantSlot: p.participantSlot } },
      create: data, update: data });
  }
  if (timeline) {
    const data = { status: "AVAILABLE" as const, payload: timeline, fetchedAt: new Date() };
    await tx.matchTimeline.upsert({ where: { matchId: record.id }, create: { matchId: record.id, ...data }, update: data });
    return true;
  }
  const old = await tx.matchTimeline.findUnique({ where: { matchId: record.id } });
  if (old?.status === "AVAILABLE" && old.payload) return true;
  const absent = { status: "UNAVAILABLE" as const, fetchedAt: new Date() };
  await tx.matchTimeline.upsert({ where: { matchId: record.id }, create: { matchId: record.id, ...absent }, update: absent });
  return false;
}
