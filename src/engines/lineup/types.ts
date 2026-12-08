import { z } from "zod";
import { roles } from "@/config/player-analytics";
import { dimensions, objectives, styleAxes } from "@/config/lineup";
const role = z.enum(roles),
  id = z.string().min(1),
  time = z.iso.datetime();
const score = z.number().min(0).max(100).nullable(),
  fraction = z.number().min(0).max(1),
  count = z.number().int().nonnegative();
const source = z.enum(["DEMO", "RIOT"]);
export const lockSchema = z.partialRecord(z.enum([...roles, "BENCH"]), id);
export type Locks = z.infer<typeof lockSchema>;
export const signalSchema = z.object({ score, games: count });
export const roleEvidence = z.object({
  asOf: time,
  version: id,
  matchIds: z.array(id).max(50),
  sample: count,
  valid: count,
  coverage: fraction,
  confidence: z.enum(["INSUFFICIENT", "LOW", "MEDIUM", "HIGH"]),
  limit: count,
  patch: z.string().nullable(),
  championPool: z.array(z.object({ id: z.number().int().positive(), name: id, games: count })).max(50).optional(),
  performance: score,
  consistency: score,
  mid: signalSchema,
  signals: z.record(z.enum(styleAxes), signalSchema),
});
export type RoleEvidence = z.infer<typeof roleEvidence>;
export const memberSchema = z.object({
  id,
  name: id,
  membershipId: id,
  primaryRole: role,
  eligibleRoles: z.array(role).min(1).max(5),
  profiles: z.partialRecord(role, roleEvidence),
});
export type Member = z.infer<typeof memberSchema>;
const tally = z.object({ joint: count, total: count });
export const pairSchema = z.object({
  a: id,
  b: id,
  roleA: role,
  roleB: role,
  games: count,
  matchIds: z.array(id).max(50),
  wins: count,
  results: count,
  kills: tally,
  objectives: tally,
  observed: score,
  predicted: score,
  observedCoverage: fraction,
  styleInputs: z
    .array(z.object({ playerId: id, axis: z.enum(styleAxes), score, games: count, asOf: time.nullable() }))
    .max(2),
  combined: z.number().min(0).max(100),
  label: z.enum(["OBSERVED", "PREDICTED", "BLENDED", "PRIOR_ONLY"]),
  alpha: fraction,
  confidence: z.enum(["LOW", "MEDIUM", "HIGH"]),
  reason: id,
});
export type Pair = z.infer<typeof pairSchema>;
const weights = z.object({
  objectives: z.record(z.enum(objectives), z.record(z.enum(dimensions), count)),
  pairs: z.array(z.object({ a: role, b: role, weight: count })).length(10),
});
export const contextSchema = z.object({
  weights,
  version: id,
  asOf: time,
  source,
  patch: z.string().nullable(),
  queue: z.literal(420),
  limit: z.literal(50),
  members: z.array(memberSchema).max(6),
  pairs: z.record(z.string(), pairSchema),
  locks: lockSchema,
});
export type LineupContext = z.infer<typeof contextSchema>;
const dimension = z.object({ score, coverage: fraction });
const rating = z.object({ score, coverage: fraction });
export const optionSchema = z.object({
  key: id,
  starters: z.record(role, id),
  bench: id,
  dimensions: z.record(z.enum(dimensions), dimension),
  late: dimension,
  ratings: z.record(z.enum(objectives), rating),
  observedPairs: count,
  profileCount: count,
  confidence: z.enum(["LOW", "MEDIUM", "HIGH"]),
  pairKeys: z.array(id).length(10),
});
export type Option = z.infer<typeof optionSchema>;
export const confirmationSchema = z.object({
  weights,
  objective: z.enum(objectives),
  version: id,
  asOf: time,
  confirmedAt: time,
  source,
  patch: z.string().nullable(),
  queue: z.literal(420),
  limit: z.literal(50),
  revision: count,
  optionId: z.uuid(),
  preparationId: z.uuid(),
  teamId: z.uuid(),
  opponentId: z.uuid().nullable(),
  locks: lockSchema,
  members: z.array(memberSchema).length(6),
  pairs: z.array(pairSchema).length(10),
  option: optionSchema,
});
export type Confirmation = z.infer<typeof confirmationSchema>;
