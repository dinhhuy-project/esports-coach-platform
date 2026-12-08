import type { PrismaClient } from "../src/generated/prisma/client";
import { roles } from "../src/config/player-analytics";
import { analyticsGame, demoChampions } from "./fixtures/player-analytics";
const name = "Sông Hồng · DEMO M06";
const marks = roles.map((_, i) => "DEMO-M06-" + i);
function scoutingGame(index: number, asOf: string) {
  const g = analyticsGame(index, "TOP", asOf);
  const weak = index >= 10 && index < 16;
  for (const s of g.slots) {
    const stats = s.stats!;
    stats.kills = stats.deaths = stats.assists = 0;
    if (s.slot === 1) {
      stats.goldEarned = weak ? 3500 : 24000;
      stats.totalDamageDealtToChampions = weak ? 3500 : 65000;
    }
  }
  for (const [minute, frame] of g.frames.entries()) {
    for (const s of g.slots)
      frame.participantFrames[s.slot].totalGold = Math.round(500 + (s.stats!.goldEarned! - 500) * minute / 30);
    frame.events = [];
    if (!minute) continue;
    const earlyDeath = index % 2 === 0 && minute === 10;
    const redKill = earlyDeath || (weak ? minute % 4 !== 0 : minute % 3 === 0);
    const killer = redKill ? 6 + minute % 5 : (weak || minute % 3 === 2 ? 2 + minute % 4 : 1);
    const victim = redKill ? (earlyDeath || (weak && minute >= 15) ? 1 : 2 + minute % 4) : 6 + minute % 5;
    const assistant = (redKill ? 6 : 1) + killer % 5;
    frame.events.push({ type: "CHAMPION_KILL", timestamp: frame.timestamp,
      killerId: killer, victimId: victim, assistingParticipantIds: [assistant] });
    g.slots[killer - 1].stats!.kills!++;
    g.slots[victim - 1].stats!.deaths!++;
    g.slots[assistant - 1].stats!.assists!++;
    if (minute % 6 === 0)
      frame.events.push({ type: "ELITE_MONSTER_KILL", timestamp: frame.timestamp, killerId: 2, assistingParticipantIds: [1] });
  }
  return g;
}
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
      const matches = await tx.match.findMany({
        where: { ownerId, source: "DEMO", externalMatchId: { startsWith: "M06_DEMO_" } },
        orderBy: { externalMatchId: "asc" },
        select: { id: true, externalMatchId: true, participants: { orderBy: { participantSlot: "asc" },
          select: { participantSlot: true, championId: true } } },
      });
      const complete = prior && existing.length === 5 && matches.length === 19 &&
        matches.every((m, i) => m.externalMatchId === "M06_DEMO_" + String(i).padStart(3, "0"));
      if (!complete && (prior || existing.length || matches.length)) throw Error("Dữ liệu DEMO M06 đã tồn tại một phần.");
      const legacy = matches.filter((m, i) => m.participants.length === 10 &&
        m.participants.every((p, j) => p.participantSlot === j + 1 && p.championId === (j === 0 && i < 10 ? 86 : 24)));
      const ids = complete ? marks.map((m) => existing.find((p) => p.puuid === m)!.id) : [];
      if (complete && !legacy.length) return { opponentId: prior.id, ids };
      const opponent = prior ?? await tx.team.create({ data: { ownerId, kind: "OPPONENT", region: "VN", name } });
      for (const [i, role] of (complete ? [] : roles).entries()) {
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
      for (const [id, name] of demoChampions)
        await tx.champion.upsert({
          where: { id },
          create: { id, name, slug: name, catalogVersion: "DEMO" },
          update: {},
        });
      const asOf = new Date().toISOString();
      for (let i = 0; i < 19; i++) {
        const previous = matches[i];
        if (previous && !legacy.includes(previous)) continue;
        const flex = i >= 16, g = scoutingGame(i, asOf);
        const m = previous ?? await tx.match.create({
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
        const participants = g.slots.map((s, j) => {
          const observedMembers = flex ? (i === 18 ? 4 : 5) : 1;
          const playerId = j < observedMembers ? ids[j] : null;
          // For Jax games swap the two top-lane picks.
          const pick = i >= 10 && (j === 0 || j === 5) ? 5 - j : j;
          return {
            ownerId, matchId: m.id, participantSlot: s.slot, side: s.side, role: s.role,
            playerId, stats: s.stats!, championId: demoChampions[pick][0],
          };
        });
        if (previous) {
          for (const { matchId, participantSlot, stats, championId } of participants)
            await tx.matchParticipant.update({ where: { matchId_participantSlot: { matchId, participantSlot } }, data: { stats, championId } });
        } else await tx.matchParticipant.createMany({ data: participants });
        if (i === 15 || flex) continue;
        const payload = { version: 1, frames: g.frames };
        await tx.matchTimeline.upsert({
          where: { matchId: m.id },
          update: { status: "AVAILABLE", payload },
          create: {
            matchId: m.id,
            status: "AVAILABLE",
            payload,
            fetchedAt: new Date(asOf),
          },
        });
      }
      return { opponentId: opponent.id, ids };
    },
    { timeout: 30000 },
  );
}
