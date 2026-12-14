import { z } from "zod";
import { commandSchema, sideSchema } from "@/engines/draft/standard";
import { seriesContextSchema } from "@/modules/series/contracts";
export const newDraft = z.strictObject({
  preparationId: z.uuid(),
  ownSide: sideSchema,
  series: seriesContextSchema.optional(),
  gameNumber: z.number().int().min(1).max(5).optional(),
});
export const changeDraft = z.strictObject({
  expectedRevision: z.number().int().min(0).max(2147483646),
  command: commandSchema,
});
export type ChangeDraft = z.infer<typeof changeDraft>;
