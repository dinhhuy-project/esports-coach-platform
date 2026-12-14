import {matchWindow} from "@/config/match-window";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";

export class SyncFault extends Error {
  constructor(readonly code: string, readonly retryMs?: number) { super(code); }
}

export const soloQueue = 420;
export type HistoryQueue = 420 | 440;
export const identifier = z.string().min(1).max(160);
export const matchId = z.string().regex(/^[A-Z0-9]{2,6}_\d+$/);
export const catalogVersion = z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/);
const count = z.number().int().nonnegative();
const optionalStat = count.nullish().transform((value) => value ?? null);
const slot = z.number().int().min(1).max(10);
export const accountSchema = z.object({ puuid: identifier });
export const summonerSchema = z.object({ summonerLevel: count, profileIconId: count.optional() });
export const topMasteries = z.array(z.object({
  championId: count.positive(), championLevel: count, championPoints: count,
})).max(3);
export const riotProfileSchema = z.object({
  fetchedAt: z.iso.datetime(), summonerLevel: count.nullable(), profileIconId: count.nullable().optional(), mastery: topMasteries.nullable(),
});
const leagueEntry = z.object({
  queueType: identifier, tier: identifier, rank: identifier, leaguePoints: count, wins: count, losses: count,
});
export const ranksSchema = z.array(leagueEntry).max(20);
export const storedRank = z.object({ entry: leagueEntry.nullable(), fetchedAt: z.iso.datetime(), platform: identifier });
export const idsSchema = z.array(matchId).max(matchWindow);
export const statsSchema = z.object({
  kills: optionalStat, deaths: optionalStat, assists: optionalStat, goldEarned: optionalStat,
  totalMinionsKilled: optionalStat, neutralMinionsKilled: optionalStat, visionScore: optionalStat,
  doubleKills: optionalStat, tripleKills: optionalStat, quadraKills: optionalStat, pentaKills: optionalStat,
  wardsPlaced: optionalStat, wardsKilled: optionalStat, totalDamageDealtToChampions: optionalStat,
  gameEndedInEarlySurrender: z.boolean().nullish().transform((value) => value ?? null),
});
const participant = statsSchema.extend({
  participantId: slot, teamId: z.union([z.literal(100), z.literal(200)]), puuid: identifier,
  championId: count.positive(), teamPosition: z.string().nullish(), win: z.boolean(),
});
const metadata = z.object({ matchId });
export const matchSchema = z.object({ metadata, info: z.object({
  queueId: count, gameVersion: z.string().regex(/^\d+\.\d+(?:\.\d+)*$/),
  gameDuration: count, gameStartTimestamp: count.positive().max(8640000000000000), endOfGameResult: z.string().optional(),
  participants: z.array(participant).length(10),
}) });
export function canonicalRole(value?: string | null): Role | null {
  switch (value) {
    case "TOP": return "TOP";
    case "JUNGLE": return "JUNGLE";
    case "MIDDLE": return "MID";
    case "BOTTOM": return "ADC";
    case "UTILITY": return "SUPPORT";
    default: return null;
  }
}

export function normalizeMatch(raw: z.infer<typeof matchSchema>, expectedId: string, puuid: string, queue: HistoryQueue = soloQueue) {
  const { info } = raw;
  if (raw.metadata.matchId !== expectedId) throw new SyncFault("MATCH_ID_MISMATCH");
  const [major, minor] = info.gameVersion.split(".").map(Number);
  const oldMilliseconds = major < 11 || (major === 11 && minor < 20);
  const durationSeconds = oldMilliseconds ? Math.floor(info.gameDuration / 1000) : info.gameDuration;
  if (info.queueId !== queue || durationSeconds < 300 || /abort|remake/i.test(info.endOfGameResult ?? "")) return null;
  const rows = info.participants;
  if (new Set(rows.map((p) => p.participantId)).size !== 10 || new Set(rows.map((p) => p.puuid)).size !== 10 ||
      !rows.some((p) => p.puuid === puuid) || rows.filter((p) => p.teamId === 100).length !== 5) {
    throw new SyncFault("INVALID_PARTICIPANTS");
  }
  const winners = rows.filter((p) => p.win);
  if (winners.length && (winners.length !== 5 || new Set(winners.map((p) => p.teamId)).size !== 1)) {
    throw new SyncFault("INVALID_RESULT");
  }
  const side = (id: number) => id === 100 ? "BLUE" as const : "RED" as const;
  return {
    externalMatchId: expectedId, queueId: info.queueId, patch: info.gameVersion.split(".").slice(0, 2).join("."),
    durationSeconds, playedAt: new Date(info.gameStartTimestamp),
    winningSide: winners.length ? side(winners[0].teamId) : null,
    participants: rows.map((p) => ({ participantSlot: p.participantId, externalPuuid: p.puuid,
      championId: p.championId, side: side(p.teamId), role: canonicalRole(p.teamPosition), stats: statsSchema.parse(p) })),
  };
}
export type ImportedMatch = NonNullable<ReturnType<typeof normalizeMatch>>;

const framePlayer = z.object({ participantId: slot, totalGold: optionalStat, xp: optionalStat,
  minionsKilled: optionalStat, jungleMinionsKilled: optionalStat, level: optionalStat });
const event = z.object({ type: identifier, timestamp: count, killerId: count.optional(), victimId: count.optional(),
  assistingParticipantIds: z.array(slot).max(10).optional(), monsterType: identifier.optional(),
  monsterSubType: identifier.optional(), buildingType: identifier.optional(), teamId: count.optional() });
const evidenceEvents = new Set(["CHAMPION_KILL", "ELITE_MONSTER_KILL", "BUILDING_KILL"]);
export const timelineSchema = z.object({ metadata, info: z.object({
  participants: z.array(z.object({ participantId: slot, puuid: identifier })).length(10),
  frames: z.array(z.object({ timestamp: count, participantFrames: z.record(z.string(), framePlayer),
    events: z.array(event).max(5000).transform((events) => events.filter((item) => evidenceEvents.has(item.type))) })).min(1).max(600),
}) });
export function normalizeTimeline(raw: z.infer<typeof timelineSchema>, match: ImportedMatch) {
  const players = new Map(match.participants.map((p) => [p.participantSlot, p.externalPuuid]));
  if (raw.metadata.matchId !== match.externalMatchId || new Set(raw.info.participants.map((p) => p.participantId)).size !== 10 ||
      raw.info.participants.some((p) => players.get(p.participantId) !== p.puuid)) throw new SyncFault("INVALID_TIMELINE");
  const frames = raw.info.frames;
  if (frames.some((frame, i) => (i > 0 && frame.timestamp < frames[i - 1].timestamp) ||
      Object.entries(frame.participantFrames).some(([id, player]) => id !== String(player.participantId)))) {
    throw new SyncFault("INVALID_TIMELINE");
  }
  return { version: 1, frames: raw.info.frames };
}

export function routing(platform: string) {
  // ACCOUNT-V1 uses one of three replicated account clusters. MATCH-V5 has a separate SEA cluster.
  switch (platform) {
    case "VN2": case "SG2": case "TW2": case "OC1": return { account: "asia", match: "sea", league: platform.toLowerCase() };
    case "KR": case "JP1": return { account: "asia", match: "asia", league: platform.toLowerCase() };
    case "EUW1": case "EUN1": case "TR1": case "RU": return { account: "europe", match: "europe", league: platform.toLowerCase() };
    case "NA1": case "BR1": case "LA1": case "LA2": return { account: "americas", match: "americas", league: platform.toLowerCase() };
    default: throw new SyncFault("UNSUPPORTED_PLATFORM");
  }
}
