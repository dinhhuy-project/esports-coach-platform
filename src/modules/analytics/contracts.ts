import { z } from "zod";
import { roles } from "@/config/player-analytics";
import { categories } from "@/engines/player/types";

const source = z.enum(["RIOT", "DEMO"]).default("RIOT");
export const analyzeInput = z.strictObject({
  source,
  patch: z
    .string()
    .regex(/^\d{1,3}\.\d{1,3}$/)
    .nullable()
    .default(null),
  limit: z.number().int().min(30).max(50).default(50),
});
export const profileQuery = z.strictObject({
  source,
  role: z.enum(roles).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});
export const overrideInput = z.strictObject({
  source,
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
