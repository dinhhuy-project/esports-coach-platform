import { z } from "zod";
import { roles } from "@/config/player-analytics";
import { confirmationSchema, optionSchema, pairSchema, roleEvidence } from "@/engines/lineup/types";
import { reportSchema } from "@/engines/scouting/report";

import { analysisSchema } from "@/engines/draft/composition";
import { finalSheetSchema } from "@/engines/draft/final-sheet";

const role = z.enum(roles);
export const tacticsVersion = "tactics-1.1.0";
export const focusSchema = z.enum(["TOP", "BOT", "RIVER", "TEMPO", "SCALE", "BALANCED"]);
export type Focus = z.infer<typeof focusSchema>;
const picks = z.record(role, z.number().int().positive());
export const confirmedDraftSchema = z
  .strictObject({
    status: z.literal("CONFIRMED"),
    preparationId: z.uuid(),
    optionId: z.uuid(),
    draftId: z.uuid(),
    revision: z.number().int().positive(),
    own: picks,
    opponent: z.partialRecord(z.enum(roles), z.number().int().positive()),
    opponentPicks: z.array(z.number().int().positive()).length(5).optional(),
  })
  .refine((d) => {
    const assigned = Object.values(d.opponent);
    const selected = d.opponentPicks ?? assigned;
    return (
      new Set(assigned).size === assigned.length &&
      assigned.every((id) => selected.includes(id)) &&
      new Set([...Object.values(d.own), ...selected]).size === 10 &&
      selected.length === 5
    );
  });
export type ConfirmedDraft = z.infer<typeof confirmedDraftSchema>;

const count = z.number().int().nonnegative();
const confidence = roleEvidence.shape.confidence;
const observation = reportSchema.shape.players.element.shape.roles.element;
const opponentRole = observation
  .pick({
    role: true,
    sample: true,
    coverage: true,
    confidence: true,
    phases: true,
    threats: true,
    deaths: true,
    deficit: true,
    medianGd15: true,
    laneWeakness: true,
    resourceGames: true,
    hypothesis: true,
    goldShare: true,
    damageShare: true,
  })
  .extend({ matchIds: z.array(z.string()) });
export const opponentSchema = reportSchema
  .pick({ name: true, opponentId: true, asOf: true, version: true, filters: true, team: true })
  .extend({
    players: z.array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        declaredRole: role.nullable(),
        roles: z.array(opponentRole),
      }),
    ),
  });
export const ruleMatchSchema = z.object({
  id: z.string(),
  focus: focusSchema,
  group: z.enum(["STRATEGY", "DRAFT_NOTE"]),
  priority: count,
  required: z.string(),
  evidence: z.array(z.string()),
  sample: count.nullable(),
  fit: z.number().min(0).max(100).nullable(),
  confidence,
  action: z.string(),
  condition: z.string(),
  fallback: z.string(),
});
export type RuleMatch = z.infer<typeof ruleMatchSchema>;
const note = z
  .string()
  .trim()
  .min(1)
  .max(400)
  .refine((value) => !value.includes("\0"));
export const editsSchema = z.strictObject({ strategy: note.optional(), roles: z.partialRecord(role, note) });
export type Edits = z.infer<typeof editsSchema>;
export const planSchema = z.object({
  version: z.enum(["tactics-1.0.0", tacticsVersion]),
  analysis: analysisSchema.optional(),
  finalSheet: finalSheetSchema.optional(),
  generatedAt: z.iso.datetime(),
  preparationId: z.uuid(),
  optionId: z.uuid(),
  scoutingId: z.uuid().nullable(),
  home: z.object({
    source: confirmationSchema.shape.source,
    queue:z.union([z.literal(420),z.literal(440)]).optional(),
    flexEvidence:confirmationSchema.shape.flexEvidence,
    coachNote:confirmationSchema.shape.coachNote,
    patch: z.string().nullable(),
    asOf: z.iso.datetime(),
    lineupVersion: z.string(),
    confirmedAt: z.iso.datetime(),
    limit: count,
    objective: confirmationSchema.shape.objective,
    starters: z.record(
      role,
      z.object({ id: z.string(), name: z.string(), profile: roleEvidence.nullable() }),
    ),
    pairs: z.array(pairSchema).max(10),
    dimensions: optionSchema.shape.dimensions,
    strengths: z.array(z.string()),
    weaknesses: z.array(z.string()),
    composition: z.discriminatedUnion("stage", [
      z.object({ stage: z.literal("POTENTIAL") }),
      z.object({ stage: z.literal("CONFIRMED"), draft: confirmedDraftSchema }),
    ]),
  }),
  opponent: opponentSchema.nullable(),
  scoutingUse: z.enum(["COMPARABLE", "MISSING", "SOURCE_MISMATCH", "PATCH_MISMATCH", "LEGACY_RIOT"]),
  strategy: z.object({
    primary: ruleMatchSchema,
    secondary: z.array(ruleMatchSchema),
    alternatives: z.array(ruleMatchSchema),
  }),
  tasks: z.record(
    role,
    z.object({
      playerId: z.string(),
      focus: focusSchema,
      ruleId: z.string(),
      action: z.string(),
      reason: z.string(),
      condition: z.string(),
      fallback: z.string(),
    }),
  ),
});
export type TacticalPlan = z.infer<typeof planSchema>;
