import { z } from "zod";
import { components, phases, radarAxes, roles } from "@/config/player-analytics";

export type Value = number | null;
export type Stats = {
  kills: Value;
  assists: Value;
  deaths: Value;
  goldEarned: Value;
  totalMinionsKilled: Value;
  neutralMinionsKilled: Value;
  totalDamageDealtToChampions: Value;
  visionScore: Value;
  wardsPlaced: Value;
  doubleKills?: Value;
  tripleKills?: Value;
  quadraKills?: Value;
  pentaKills?: Value;
};
export type Slot = {
  slot: number;
  role: (typeof roles)[number] | null;
  side: "BLUE" | "RED";
  stats: Stats | null;
};
const n = z.number().finite().nullable();
const count = z.number().int().nonnegative();
const rawCounter = count.nullish();
const framePlayer = z.object({
  participantId: z.number().int().min(1).max(10),
  totalGold: rawCounter,
  xp: rawCounter,
  minionsKilled: rawCounter,
  jungleMinionsKilled: rawCounter,
});
export const timelinePayload = z.object({
  version: z.literal(1),
  frames: z
    .array(
      z.object({
        timestamp: count,
        participantFrames: z.record(z.string(), framePlayer),
        events: z.array(
          z.object({
            type: z.string(),
            timestamp: count,
            killerId: rawCounter,
            victimId: rawCounter,
            assistingParticipantIds: z.array(count).optional(),
            teamId: rawCounter,
          }),
        ),
      }),
    )
    .max(600),
});
export type Frame = z.infer<typeof timelinePayload>["frames"][number];
export type Source = "RIOT" | "DEMO";
export const rankedQueue = z.union([z.literal(420), z.literal(440)]);
export type RankedQueue = z.infer<typeof rankedQueue>;
export type Filters = { queueId?: RankedQueue; source: Source; limit: number; patch: string | null };
export type Game = {
  id: string;
  playedAt: string;
  duration: number;
  queueId: number | null;
  patch: string;
  source: Source;
  championId: number;
  championName: string;
  ownSlot: number;
  winningSide: Slot["side"] | null;
  slots: Slot[];
  frames: Frame[];
};

const evidence = z.object({ score: n, games: count });
const trace = z.object({
  metric: z.string(),
  raw: n,
  score: n,
  weight: z.number(),
  lower: z.number(),
  upper: z.number(),
});
export const matchEvidence = z.object({
  id: z.string(),
  playedAt: z.iso.datetime(),
  patch: z.string(),
  duration: count,
  championId: count,
  championName: z.string(),
  side: z.enum(["BLUE","RED"]).optional(),
  doubleKills: rawCounter,
  tripleKills: rawCounter,
  quadraKills: rawCounter,
  pentaKills: rawCounter,
  csPerMinute: n.optional(),
  kills: count.nullable().optional(),
  deaths: count.nullable().optional(),
  assists: count.nullable().optional(),
  win: z.boolean().nullable(),
  score: n,
  weight: z.number().nonnegative(),
  coverage: z.number(),
  timeline: z.boolean(),
  objectiveEvidence: z.object({
    value: n, observed: count, credited: count, unknown: count,
  }).optional(),
  components: z.record(z.enum(components), n),
  phases: z.record(z.enum(phases), n),
  metrics: z.array(trace),
});
export type MatchEvidence = z.infer<typeof matchEvidence>;
export const categories = ["Signature", "Comfort", "Experimental"] as const;
export const championEntry = z.object({
  id: count,
  name: z.string(),
  games: count,
  wins: count,
  knownResults: count,
  winRate: n,
  adjustedWinRate: n,
  pickRate: z.number(),
  performance: n,
  scoredGames: count,
  effectiveSample: z.number(),
  lastPlayed: z.iso.datetime(),
  category: z.enum(categories).nullable(),
  oneTrick: z.boolean(),
  relativeGap: n,
  peerGames: count,
});
export const profileSchema = z.object({
  version: z.string(),
  role: z.enum(roles),
  asOf: z.iso.datetime(),
  source: z.enum(["RIOT", "DEMO"]),
  queueId: rankedQueue,
  patch: z.string().nullable(),
  patches: z.array(z.string()),
  limit: count,
  halfLifeDays: z.number(),
  sample: count,
  valid: count,
  windowStart: z.iso.datetime().nullable(),
  windowEnd: z.iso.datetime().nullable(),
  effectiveSample: z.number(),
  coverage: z.number(),
  confidence: z.enum(["INSUFFICIENT", "LOW", "MEDIUM", "HIGH"]),
  performance: n,
  consistency: n,
  phases: z.record(z.enum(phases), evidence),
  radar: z.record(z.enum(radarAxes), evidence),
  components: z.record(z.enum(components), evidence),
  pool: z.array(championEntry),
  history: z.array(matchEvidence),
});
export type Profile = z.infer<typeof profileSchema>;
