import {sharedReportSchema} from "./shared-snapshot";
import {matchWindow,legacyMatchWindow} from "@/config/match-window";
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
  matchIds: z.array(id).max(legacyMatchWindow),
  sample: count,
  valid: count,
  coverage: fraction,
  confidence: z.enum(["INSUFFICIENT", "LOW", "MEDIUM", "HIGH"]),
  limit: count,
  patch: z.string().nullable(),
  championPool: z.array(z.object({ id: z.number().int().positive(), name: id, games: count })).max(legacyMatchWindow).optional(),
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
  identity:z.object({gameName:z.string(),tagLine:z.string(),profileIconId:z.number().int().nonnegative().nullable(),summonerLevel:z.number().int().nonnegative().nullable()}).optional(),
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
  matchIds: z.array(id).max(legacyMatchWindow),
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
  queue: z.union([z.literal(420),z.literal(440)]),
  limit: z.union([z.literal(matchWindow),z.literal(legacyMatchWindow)]),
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
  confidence: z.enum(["INSUFFICIENT","LOW", "MEDIUM", "HIGH"]),
  pairKeys: z.array(id).max(10),
}).refine(o=>o.key==="FLEX_COACH"?
 o.pairKeys.length===0&&o.late.score===null&&o.late.coverage===0&&Object.values(o.dimensions).every(d=>d.score===null&&d.coverage===0)&&
 Object.values(o.ratings).every(r=>r.score===null&&r.coverage===0):
 o.pairKeys.length===10&&o.confidence!=="INSUFFICIENT");
export type Option = z.infer<typeof optionSchema>;
export const confirmationSchema = z.object({
  weights,
  objective: z.enum(objectives),
  version: id,
  asOf: time,
  confirmedAt: time,
  source,
  patch: z.string().nullable(),
  queue: z.union([z.literal(420),z.literal(440)]),
  limit: z.union([z.literal(matchWindow),z.literal(legacyMatchWindow)]),
  revision: count,
  optionId: z.uuid(),
  preparationId: z.uuid(),
  teamId: z.uuid(),
  opponentId: z.uuid().nullable(),
  locks: lockSchema,
  members: z.array(memberSchema).length(6),
  pairs: z.array(pairSchema).max(10),
  basis:z.enum(["SOLO","FLEX"]).optional(),
  flexEvidence:sharedReportSchema.optional(),
  coachNote:z.string().trim().min(10).max(500).refine(v=>!v.includes("\0")).optional(),
  option: optionSchema,
}).superRefine((c,ctx)=>{
 const bad=()=>ctx.addIssue({code:"custom",message:"Invalid lineup evidence basis"});
 const starters=Object.values(c.option.starters);
 if(new Set([...starters,c.option.bench]).size!==6||new Set(c.members.map(m=>m.id)).size!==6||
  !c.members.some(m=>m.id===c.option.bench)||Object.entries(c.option.starters).some(([r,id])=>!c.members.some(m=>m.id===id&&m.eligibleRoles.includes(r as typeof m.primaryRole))))bad();
 if(c.queue===420){if(c.basis==="FLEX"||c.flexEvidence||c.pairs.length!==10||c.option.pairKeys.length!==10)bad();}
 else{
  const e=c.flexEvidence;
  if(c.basis!=="FLEX"||c.limit!==matchWindow||!e||e.players.length!==5||c.pairs.length||c.option.pairKeys.length||
    e.source!==c.source||e.patch!==c.patch||e.asOf!==c.asOf||e.games===0&&!c.coachNote||
    e.players.some(p=>c.option.starters[p.role]!==p.id))bad();
 }
});
export type Confirmation = z.infer<typeof confirmationSchema>;
