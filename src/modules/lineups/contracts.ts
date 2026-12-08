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
  opponentId: z.uuid().nullable().default(null),
});
export type Filters = z.infer<typeof filtersInput>;
