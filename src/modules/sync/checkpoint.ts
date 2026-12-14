import {matchWindow,legacyMatchWindow} from "@/config/match-window";
import { z } from "zod";
import { catalogVersion, identifier, matchId } from "@/integrations/riot/contracts";

const historyQueue = z.union([z.literal(420), z.literal(440)]).default(420);
export const createInput = z.strictObject({ playerId: z.uuid(), queueId: historyQueue, count: z.number().int().min(1).max(matchWindow).default(matchWindow) });
const count = z.number().int().min(0).max(legacyMatchWindow);
export const checkpointSchema = z.object({
  version: z.literal(1), queueId: historyQueue, identity: z.object({ gameName: identifier, tagLine: identifier, platform: identifier }),
  puuid: identifier.nullable(), rankDone: z.boolean(), catalogVersion: catalogVersion.nullable(),
  ids: z.array(matchId).max(legacyMatchWindow).nullable(), index: count, stored: count, skipped: count,
  missingDetails: count, missingTimelines: count,
}).refine((cp) => cp.index === cp.stored + cp.skipped + cp.missingDetails &&
  cp.index <= (cp.ids?.length ?? 0) && cp.missingTimelines <= cp.stored &&
  (!cp.rankDone || cp.puuid !== null) &&
  (!cp.ids || (cp.rankDone && new Set(cp.ids).size === cp.ids.length)));
export type Checkpoint = z.infer<typeof checkpointSchema>;

export function initialCheckpoint(identity: Checkpoint["identity"], queueId: Checkpoint["queueId"] = 420): Checkpoint {
  return { version: 1, queueId, identity, puuid: null, rankDone: false, catalogVersion: null, ids: null,
    index: 0, stored: 0, skipped: 0, missingTimelines: 0, missingDetails: 0 };
}
