import { Prisma, type PrismaClient } from "../src/generated/prisma/client";
import { analyticsGame } from "./fixtures/player-analytics";

const champions = [
  [86, "Garen"],
  [19, "Warwick"],
  [1, "Annie"],
  [22, "Ashe"],
  [89, "Leona"],
  [24, "Jax"],
  [254, "Vi"],
  [103, "Ahri"],
  [51, "Caitlyn"],
  [40, "Janna"],
] as const;
export async function seedAnalyticsDemo(db: PrismaClient, ownerId: string) {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"demo:analytics:" + ownerId},0))`;
      if (!(await tx.user.findFirst({ where: { id: ownerId, isDemo: true }, select: { id: true } })))
        throw new Error("Cần workspace DEMO.");
      for (const [id, name] of champions)
        await tx.champion.upsert({
          where: { id },
          create: { id, name, slug: name, catalogVersion: "DEMO" },
          update: {},
        });
      const puuid = "DEMO-M04-Flex";
      const p = await tx.player.upsert({
        where: { ownerId_puuid: { ownerId, puuid } },
        update: {},
        create: {
          ownerId,
          puuid,
          displayName: "Minh · DEMO Flex",
          gameName: "DEMO Flex",
          tagLine: "DEMO",
          platform: "VN2",
        },
      });
      const anchor = new Date().toISOString();
      for (let i = 0; i < 12; i++) {
        const game = analyticsGame(i, i < 7 ? "TOP" : "SUPPORT", anchor);
        const externalMatchId = "M04_" + game.id;
        const saved = await tx.match.findUnique({
          where: { ownerId_externalMatchId: { ownerId, externalMatchId } },
          select: { source: true, participants: { where: { playerId: p.id }, select: { playerId: true } } },
        });
        if (saved) {
          if (saved.source !== "DEMO" || saved.participants.length !== 1) throw new Error("Xung đột dữ liệu mẫu.");
          continue;
        }
        const record = await tx.match.create({
          data: {
            ownerId,
            source: "DEMO",
            externalMatchId,
            queueId: 420,
            patch: "16.23",
            durationSeconds: game.duration,
            playedAt: new Date(game.playedAt),
            winningSide: i % 3 === 2 ? "RED" : "BLUE",
          },
        });
        const rows = game.slots.map((slot) => {
          const self = slot.slot === game.ownSlot;
          const stats = {
            ...slot.stats!,
            kills: 3 + ((i + slot.slot) % 5),
            assists: 4 + (i % 3),
            deaths: 1 + (i % 4),
          };
          if (self && i === 10) {
            stats.visionScore = null;
            stats.wardsPlaced = null;
          }
          return {
            matchId: record.id,
            ownerId,
            participantSlot: slot.slot,
            role: slot.role,
            side: slot.side,
            stats,
            championId: champions[(slot.slot - 1 + (i % 3 === 2 ? 5 : 0)) % 10][0],
            playerId: self ? p.id : null,
          };
        });
        await tx.matchParticipant.createMany({ data: rows });
        const available = i !== 6 && i !== 10;
        await tx.matchTimeline.create({
          data: {
            matchId: record.id,
            status: available ? "AVAILABLE" : "UNAVAILABLE",
            payload: available ? { version: 1, frames: game.frames } : Prisma.DbNull,
            fetchedAt: new Date(),
          },
        });
      }
      return p.id;
    },
    { timeout: 30000 },
  );
}
