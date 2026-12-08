import { z } from "zod";
import { editsSchema } from "@/engines/tactics/types";

const revision = z.number().int().nonnegative().max(2147483646);
export const generateInput = z.strictObject({ expectedRevision: revision });
export const changeInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("EDIT"), expectedRevision: revision, edits: editsSchema }),
  z.strictObject({ action: z.literal("FINALIZE"), expectedRevision: revision }),
]);
export const revisionQuery = z.coerce.number().int().positive().max(2147483647);
