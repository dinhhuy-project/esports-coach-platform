import { z } from "zod";
import { actionSchema, assignmentsSchema, sideSchema } from "./standard";
import { bestOfSchema, gameNumberSchema } from "./fearless";

export const finalSheetSchema = z.object({
  version: z.literal("preparation-1.0.0"),
  adviceVersion: z.string(),
  draftId: z.uuid(),
  draftRevision: z.number().int().positive(),
  ruleset: z.string(),
  ownSide: sideSchema,
  assignments: assignmentsSchema,
  turns: z.array(actionSchema.extend({ name: z.string(), catalogVersion: z.string() })).length(20),
  bench: z.object({ id: z.string(), name: z.string() }),
  team: z.string(),
  opponent: z.string().nullable(),
  series: z
    .object({
      id: z.uuid(),
      bestOf: bestOfSchema,
      game: gameNumberSchema,
      historyRevision: z.number().int().nonnegative(),
      locks: z.array(
        z.object({
          championId: z.number().int().positive(),
          name: z.string(),
          game: gameNumberSchema,
          side: sideSchema,
        }),
      ),
    })
    .nullable(),
});
