import { roles, type Role } from "../../src/config/player-analytics";
import type { Frame, Game, Stats } from "../../src/engines/player/types";

export const demoChampions = [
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

export const cutoff = "2026-12-07T00:00:00.000Z";
export function analyticsGame(index = 0, role: Role = "TOP", anchor = cutoff): Game {
  const slot = roles.indexOf(role) + 1;
  const stats: Stats = {
    kills: 5,
    assists: 5,
    deaths: 2,
    goldEarned: 13200,
    totalMinionsKilled: 150,
    neutralMinionsKilled: 30,
    totalDamageDealtToChampions: 21000,
    visionScore: 35,
    wardsPlaced: 12,
  };
  const slots = Array.from({ length: 10 }, (_, i) => ({
    slot: i + 1,
    role: roles[i % 5],
    side: i < 5 ? ("BLUE" as const) : ("RED" as const),
    stats: { ...stats },
  }));
  const frames: Frame[] = Array.from({ length: 31 }, (_, m) => ({
    timestamp: m * 60000,
    participantFrames: Object.fromEntries(
      slots.map((p) => [
        p.slot,
        {
          participantId: p.slot,
          totalGold: 500 + m * (p.side === "BLUE" ? 440 : 360),
          xp: m * (p.side === "BLUE" ? 410 : 390),
          minionsKilled: m * 5,
          jungleMinionsKilled: m,
        },
      ]),
    ),
    events:
      m === 0
        ? []
        : [
            { type: "CHAMPION_KILL", timestamp: m * 60000, killerId: slot, assistingParticipantIds: [] },
            { type: "ELITE_MONSTER_KILL", timestamp: m * 60000, killerId: 2, assistingParticipantIds: [slot] },
          ],
  }));
  return {
    id: "DEMO_" + String(index).padStart(3, "0"),
    playedAt: new Date(Date.parse(anchor) - (index + 1) * 86400000).toISOString(),
    duration: 1800,
    queueId: 420,
    patch: "16.23",
    source: "DEMO",
    championId: 900004,
    championName: "Tướng mẫu",
    ownSlot: slot,
    winningSide: "BLUE",
    slots,
    frames,
  };
}
export const demoFilter = { source: "DEMO" as const, patch: null, limit: 50 };
