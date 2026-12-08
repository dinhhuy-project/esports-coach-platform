import type { PrismaClient } from "../src/generated/prisma/client";
import { roles } from "../src/config/player-analytics";
import { analyticsGame } from "./fixtures/player-analytics";
const name = "Sông Hồng · DEMO M06";
const marks = roles.map((_, i) => "DEMO-M06-" + i);
export async function seedScoutingDemo(db: PrismaClient, ownerId: string) {
  return db.$transaction(
    async (tx) => {
      const owner = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM users WHERE id=${ownerId}::uuid AND is_demo FOR UPDATE`;
      if (!owner.length) throw Error("Cần tài khoản DEMO.");
      const existing = await tx.player.findMany({
        where: { ownerId, puuid: { in: marks } },
        select: { id: true, puuid: true },
      });
      const prior = await tx.team.findFirst({ where: { ownerId, kind: "OPPONENT", name } });
      const matchCount = await tx.match.count({
        where: { ownerId, source: "DEMO", externalMatchId: { startsWith: "M06_DEMO_" } },
      });
      if (prior && existing.length === 5 && matchCount === 19)
        return { opponentId: prior.id, ids: marks.map((m) => existing.find((p) => p.puuid === m)!.id) };
      if (prior || existing.length || matchCount) throw Error("Dữ liệu DEMO M06 đã tồn tại một phần.");
      const opponent = await tx.team.create({ data: { ownerId, kind: "OPPONENT", region: "VN", name } });
      const ids: string[] = [];
      for (const [i, role] of roles.entries()) {
        const alias = ["Sơn", "Giang", "Lam", "Phong", "Mây"][i];
        const player = await tx.player.create({
          data: {
            ownerId,
            displayName: alias + " · DEMO",
            gameName: "M06 " + alias,
            tagLine: "DEMO",
            platform: "VN2",
            puuid: marks[i],
          },
        });
        ids.push(player.id);
        await tx.teamRoster.create({
          data: {
            teamId: opponent.id,
            ownerId,
            teamKind: "OPPONENT",
            playerId: player.id,
            primaryRole: i === 4 ? null : role,
            eligibleRoles: i === 4 ? [] : [role],
          },
        });
      }
      for (const [id, name] of [
        [86, "Garen"],
        [24, "Jax"],
      ] as const)
        await tx.champion.upsert({
          where: { id },
          create: { id, name, slug: name, catalogVersion: "DEMO" },
          update: {},
        });
      const asOf = new Date().toISOString();
      for (let i = 0; i < 19; i++) {
        const flex = i >= 16,
          g = analyticsGame(i, "TOP", asOf);
        const champ = i < 10 ? 86 : 24;
        const m = await tx.match.create({
          data: {
            ownerId,
            externalMatchId: "M06_" + g.id,
            source: "DEMO",
            queueId: flex ? 440 : 420,
            patch: g.patch,
            playedAt: new Date(g.playedAt),
            durationSeconds: g.duration,
            winningSide: i % 3 === 0 ? "RED" : "BLUE",
          },
        });
        await tx.matchParticipant.createMany({
          data: g.slots.map((s, j) => {
            const playerId = flex ? (j < 5 && (i !== 18 || j < 4) ? ids[j] : null) : j === 0 ? ids[0] : null;
            const stats = { ...s.stats! };
            if (j === 0)
              Object.assign(
                stats,
                !flex && i >= 10
                  ? { goldEarned: 3500, totalDamageDealtToChampions: 3500, deaths: 16, kills: 1, assists: 0 }
                  : { goldEarned: 24000, totalDamageDealtToChampions: 65000 },
              );
            return {
              ownerId,
              matchId: m.id,
              participantSlot: s.slot,
              side: s.side,
              role: s.role,
              playerId,
              stats,
              championId: j === 0 ? champ : 24,
            };
          }),
        });
        if (i === 15 || flex) continue;
        for (const f of g.frames)
          for (const event of f.events)
            if (event.type === "CHAMPION_KILL") {
              event.victimId = i % 2 === 0 && f.timestamp === 600000 ? 1 : 6;
              event.killerId = event.victimId === 1 ? 6 : 1;
            }
        await tx.matchTimeline.create({
          data: {
            matchId: m.id,
            status: "AVAILABLE",
            payload: { version: 1, frames: g.frames },
            fetchedAt: new Date(asOf),
          },
        });
      }
      return { opponentId: opponent.id, ids };
    },
    { timeout: 30000 },
  );
}
