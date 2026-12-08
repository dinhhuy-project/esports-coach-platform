import type { PrismaClient } from "../src/generated/prisma/client";
import { roles, type Role } from "../src/config/player-analytics";
import { analyticsGame } from "./fixtures/player-analytics";

const players = ["An", "Bảo", "Chi", "Duy", "Hà", "Minh"];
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
export async function seedLineupDemo(db: PrismaClient, ownerId: string, teamId: string) {
  return db.$transaction(
    async (tx) => {
      const team = await tx.$queryRaw<
        { id: string }[]
      >`SELECT t.id FROM teams t JOIN users u ON u.id=t.owner_id WHERE t.id=${teamId}::uuid
      AND t.owner_id=${ownerId}::uuid AND t.kind='HOME' AND u.is_demo FOR UPDATE OF t`;
      if (!team.length) throw new Error("Cần đội nhà DEMO.");
      const marks = players.map((_, i) => "DEMO-M05-" + i);
      const existing = await tx.player.findMany({
        where: { ownerId, puuid: { in: marks } },
        select: { id: true, puuid: true },
      });
      if (
        existing.length === 6 &&
        (await tx.match.count({
          where: { ownerId, source: "DEMO", externalMatchId: { startsWith: "M05_DEMO_" } },
        })) === 12
      )
        return marks.map((mark) => existing.find((p) => p.puuid === mark)!.id);
      if (existing.length || (await tx.teamRoster.count({ where: { teamId, activeTo: null } })))
        throw new Error("Fixture M05 cần đội nhà DEMO trống.");
      const ids: string[] = [];
      for (const [i, name] of players.entries()) {
        const primaryRole = roles[i % 5],
          eligibleRoles: Role[] = primaryRole === "TOP" || primaryRole === "MID" ? ["TOP", "MID"] : [primaryRole];
        const p = await tx.player.create({
          data: {
            ownerId,
            displayName: name + " · DEMO",
            gameName: "M05 " + name,
            tagLine: "DEMO",
            platform: "VN2",
            puuid: marks[i],
          },
        });
        await tx.teamRoster.create({
          data: {
            ownerId,
            teamId,
            teamKind: "HOME",
            playerId: p.id,
            activeFrom: new Date(),
            homeSlot: i + 1,
            primaryRole,
            eligibleRoles,
          },
        });
        ids.push(p.id);
      }
      for (const [id, name] of champions)
        await tx.champion.upsert({
          where: { id },
          create: { id, name, slug: name, catalogVersion: "DEMO" },
          update: {},
        });
      const anchor = new Date().toISOString();
      for (let i = 0; i < 12; i++) {
        const g = analyticsGame(i, "TOP", anchor);
        const lineup = i < 6 ? [0, 1, 2, 3, 4] : [5, 1, 2, 3, 4];
        const match = await tx.match.create({
          data: {
            ownerId,
            externalMatchId: "M05_" + g.id,
            source: "DEMO",
            queueId: 420,
            patch: g.patch,
            playedAt: new Date(g.playedAt),
            durationSeconds: g.duration,
            winningSide: i % 3 === 1 ? "RED" : "BLUE",
          },
        });
        await tx.matchParticipant.createMany({
          data: g.slots.map((s, j) => ({
            matchId: match.id,
            ownerId,
            participantSlot: s.slot,
            role: s.role,
            side: s.side,
            championId: champions[j][0],
            playerId: j < 5 ? ids[lineup[j]] : j === 7 ? ids[i < 6 ? 5 : 0] : null,
            stats: { ...s.stats!, deaths: 1 + ((i + j) % 4) },
          })),
        });
        await tx.matchTimeline.create({
          data: {
            matchId: match.id,
            status: "AVAILABLE",
            payload: { version: 1, frames: g.frames },
            fetchedAt: new Date(),
          },
        });
      }
      return ids;
    },
    { timeout: 30000 },
  );
}
