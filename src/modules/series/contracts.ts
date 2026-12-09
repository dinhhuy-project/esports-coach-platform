import { z } from "zod";
import { actualPicksSchema, bestOfSchema, gameNumberSchema } from "@/engines/draft/fearless";
export const revisionSchema = z.number().int().nonnegative().max(2147483646);
export const seriesContextSchema = z.strictObject({
  id: z.uuid(),
  gameNumber: gameNumberSchema,
  expectedRevision: revisionSchema,
});
export type SeriesContext = z.infer<typeof seriesContextSchema>;
export const createSeriesSchema = z.strictObject({ preparationId: z.uuid(), bestOf: bestOfSchema });
export const actualInput = z.strictObject({
  expectedRevision: revisionSchema,
  confirmedActual: z.literal(true),
  operation: z.enum(["REGISTER", "CORRECT"]),
  picks: actualPicksSchema,
});
export type ActualInput = z.infer<typeof actualInput>;
