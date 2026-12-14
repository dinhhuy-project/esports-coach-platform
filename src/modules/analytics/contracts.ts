import {matchWindow,legacyMatchWindow} from "@/config/match-window";
import { z } from "zod";
import { roles } from "@/config/player-analytics";
import { categories, rankedQueue } from "@/engines/player/types";

const source = z.enum(["RIOT", "DEMO"]).default("RIOT");
export const rankedQueueQuery = z.enum(["420", "440"]).default("420").transform((v) => v === "440" ? 440 as const : 420 as const);
export const analyzeInput = z.strictObject({
  source,
  queueId: rankedQueue.default(420),
  patch: z
    .string()
    .regex(/^\d{1,3}\.\d{1,3}$/)
    .nullable()
    .default(null),
  limit: z.number().int().min(1).max(matchWindow).default(matchWindow),
});
export const profileQuery = z.strictObject({
  source,
  queueId: rankedQueueQuery,
  role: z.enum(roles).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});
export const overrideInput = z.strictObject({
  source,
  queueId: rankedQueue.default(420),
  role: z.enum(roles),
  championId: z.number().int().positive(),
  category: z.enum(categories).nullable(),
  reason: z.string().trim().min(1).max(240),
});
export const decisionsSchema = z.record(
  z.string().regex(/^\d+$/),
  z.object({
    category: z.enum(categories).nullable(),
    reason: z.string().min(1).max(240),
    actor: z.uuid(),
    changedAt: z.iso.datetime(),
  }),
);
export type Decisions = z.infer<typeof decisionsSchema>;

// Preserve the window recorded in immutable historical reports.
export const storedAnalyzeInput=analyzeInput.extend({limit:z.number().int().min(1).max(legacyMatchWindow)});
