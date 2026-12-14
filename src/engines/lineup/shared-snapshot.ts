import {z} from "zod";
import {roles} from "@/config/player-analytics";
import {statsSchema} from "@/integrations/riot/contracts";
const count=z.number().int().min(0).max(20),metric=z.object({value:z.number().finite().nonnegative().nullable(),games:count});
const id=z.string().min(1),role=z.enum(roles),tally=z.object({total:z.number().int().nonnegative(),any:z.number().int().nonnegative(),shared:z.number().int().nonnegative(),all:z.number().int().nonnegative(),games:count});
export const sharedReportSchema=z.object({
 version:z.literal("flex-shared-1.0.0"),source:z.enum(["RIOT","DEMO"]),patch:z.string().nullable(),asOf:z.iso.datetime(),exactRoles:z.boolean(),
 games:count,wins:count,losses:count,unknownResults:count,winRate:metric,duration:metric,
 confidence:z.enum(["INSUFFICIENT","LOW","MEDIUM","HIGH"]),
 players:z.array(z.object({id,role,kills:metric,deaths:metric,assists:metric,kda:metric,dpm:metric,gpm:metric,cspm:metric,vspm:metric,kp:metric,damageShare:metric})).min(2).max(5),
 damageShare:metric,goldShare:metric,groupDpm:metric,groupGpm:metric,timelineGames:count,kills:tally,objectives:tally,
 matches:z.array(z.object({id,at:z.iso.datetime(),duration:z.number().min(300),result:z.boolean().nullable(),
  roles:z.array(z.object({id,role:role.nullable(),championId:z.number().int().positive().nullable(),stats:statsSchema.nullable()})).min(2).max(5)})).max(20),
}).refine(r=>r.games===r.matches.length&&r.wins+r.losses+r.unknownResults===r.games&&
 new Set(r.matches.map(g=>g.id)).size===r.games&&new Set(r.players.map(p=>p.id)).size===r.players.length&&
 new Set(r.players.map(p=>p.role)).size===r.players.length&&r.matches.every(g=>g.roles.length===r.players.length&&r.players.every(p=>g.roles.filter(s=>s.id===p.id).length===1)));
