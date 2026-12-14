import { z } from "zod";
import { roles } from "@/config/player-analytics";
import { objectives } from "@/config/lineup";
import { analyzeInput } from "@/modules/analytics/contracts";
export const filtersInput = analyzeInput.pick({ source: true, patch: true });
export const revisionInput = z.strictObject({ expectedRevision: z.number().int().nonnegative() });
export const confirmInput = revisionInput.extend({ objective: z.enum(objectives).default("DEFAULT") });
export const generationInput = filtersInput.extend({
  ...revisionInput.shape,
  locks: z.partialRecord(z.enum([...roles, "BENCH"]), z.uuid()).default({}),
});
export const preparationInput = z.strictObject({
  teamId: z.uuid(),
  tournamentId: z.uuid().optional(),
  opponentId: z.uuid().nullable().default(null),
});
export type Filters = z.infer<typeof filtersInput>;

export const flexConfirmInput=filtersInput.extend({
 ...revisionInput.shape,asOf:z.iso.datetime(),evidenceDigest:z.string().regex(/^[0-9a-f]{64}$/),exactRoles:z.boolean().default(false),
 assignments:z.array(z.strictObject({id:z.uuid(),role:z.enum(roles)})).length(5),
 coachNote:z.string().trim().min(10).max(500).refine(v=>!v.includes("\0")).optional(),
}).strict().refine(v=>new Set(v.assignments.map(p=>p.id)).size===5&&new Set(v.assignments.map(p=>p.role)).size===5);
