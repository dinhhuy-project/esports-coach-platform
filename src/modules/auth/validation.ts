import { z } from "zod";

export const loginInput = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(128),
});

export const seedInput = loginInput.extend({
  password: z.string().min(16).max(128).refine((value) => value.trim().length >= 16),
});
