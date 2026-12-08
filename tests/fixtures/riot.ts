import { matchSchema, timelineSchema } from "@/integrations/riot/contracts";
import type { SyncSource } from "@/integrations/riot/client";

// Synthetic participants, matches and champion IDs reserved for the disposable DB.
export const fixtureChampion = 910031;
export const fixtureIds = ["VN2_70001", "VN2_70002", "VN2_70003"];
export function sampleMatch(id: string, championId = fixtureChampion) {
  return matchSchema.parse({ metadata: { matchId: id }, info: { queueId: 420, gameVersion: "16.23.111.222",
    gameStartTimestamp: 1780000000000, gameDuration: 1800, participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, puuid: "fixture-puuid-" + i, teamId: i < 5 ? 100 : 200, win: i < 5,
      teamPosition: ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY", "UNKNOWN"][i % 6],
      championId, kills: 0, goldEarned: 12000,
    })) } });
}
export function sampleTimeline(id: string) {
  return timelineSchema.parse({ metadata: { matchId: id }, info: {
    participants: sampleMatch(id).info.participants.map(({ participantId, puuid }) => ({ participantId, puuid })),
    frames: [{ timestamp: 60000, participantFrames: { "1": { participantId: 1, totalGold: 500 } },
      events: [{ type: "CHAMPION_KILL", timestamp: 60000, killerId: 1, victimId: 6, assistingParticipantIds: [2] }] }],
  } });
}
export function fixtureSource(championId = fixtureChampion): SyncSource {
  return {
    account: async (_platform, name) => ({ puuid: name === "Two" ? "fixture-puuid-1" : "fixture-puuid-0" }),
    rank: async () => [],
    ids: async (_platform, _id, count) => [...fixtureIds, fixtureIds[0]].slice(0, count),
    match: async (_platform, id) => sampleMatch(id, championId), timeline: async (_platform, id) => sampleTimeline(id),
    catalog: async () => [{ id: championId, name: "Fixture", slug: "Fixture", version: "1.2.3" }],
  };
}
