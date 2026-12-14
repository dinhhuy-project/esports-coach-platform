import {flexRules} from "@/config/flex-synergy";
import {statsSchema} from "@/integrations/riot/contracts";
import { z } from "zod";
import { memberSchema } from "./types";
import { matchWindow } from "@/config/match-window";

const id=z.string().min(1);
export const flexContextSchema=z.object({
  version:z.literal(flexRules.version), queue:z.literal(440), limit:z.literal(matchWindow),
  source:z.enum(["RIOT","DEMO"]),patch:z.string().nullable(),asOf:z.iso.datetime(),
  members:z.array(memberSchema.extend({identity:z.object({
    gameName:z.string(),tagLine:z.string(),
    profileIconId:z.number().int().nonnegative().nullable(),summonerLevel:z.number().int().nonnegative().nullable(),
  }).optional()})).max(6),
  games:z.array(z.object({
    id,at:z.iso.datetime(),endedAt:z.iso.datetime(),timelineAvailable:z.boolean().optional(),winner:z.enum(["BLUE","RED"]).nullable(),
    slots:z.array(z.object({slot:z.number().int().min(1).max(10),id:id.nullable(),role:z.enum(["TOP","JUNGLE","MID","ADC","SUPPORT"]).nullable(),side:z.enum(["BLUE","RED"]),stats:statsSchema.nullable().optional(),championId:z.number().int().positive().optional()})).max(10),
    credits:z.array(z.object({kind:z.enum(["kills","objectives"]),killer:z.number().int().min(1).max(10),assists:z.array(z.number().int().min(1).max(10)).max(10)})),
  })).max(6*matchWindow),
});
export type FlexContext=z.infer<typeof flexContextSchema>;
export type FlexAssignment={id:string;role:import("@/config/player-analytics").Role};
export type GroupReport={
  key:string;left:FlexAssignment[];right:FlexAssignment[];games:number;matchIds:string[];wins:number;results:number;
  kills:{joint:number;total:number};objectives:{joint:number;total:number};
  contributions:{id:string;kills:number;objectives:number}[];
  observed:number|null;predicted:number|null;combined:number|null;observedCoverage:number;predictedCoverage:number;alpha:number;
  label:"OBSERVED"|"PREDICTED"|"BLENDED"|"INSUFFICIENT";
  confidence:"INSUFFICIENT"|"LOW"|"MEDIUM"|"HIGH";
};
