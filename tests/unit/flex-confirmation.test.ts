import {it,expect} from "vitest";
import {generate} from "@/engines/lineup/generate";
import {confirmationSchema} from "@/engines/lineup/types";
import {flexConfirmInput} from "@/modules/lineups/contracts";
import {flexContextSchema} from "@/engines/lineup/flex-types";
import {sharedMatchReport} from "@/engines/lineup/shared-report";
import {sharedReportSchema} from "@/engines/lineup/shared-snapshot";
import {flexRules} from "@/config/flex-synergy";
import {evidenceDigest} from "@/lib/evidence-digest";
import {squad} from "../fixtures/lineup";
function snapshots(){
 const ctx=squad(),option=generate(ctx).options[0];
 const solo={...ctx,objective:"DEFAULT",revision:1,optionId:crypto.randomUUID(),preparationId:crypto.randomUUID(),teamId:crypto.randomUUID(),opponentId:null,
  confirmedAt:ctx.asOf,option,pairs:option.pairKeys.map(k=>ctx.pairs[k])};
 const assignments=Object.entries(option.starters).map(([role,id])=>({id,role:role as typeof ctx.members[number]["primaryRole"]}));
 const flex=flexContextSchema.parse({...ctx,queue:440,version:flexRules.version,games:[]});
 const report=sharedMatchReport(flex,assignments);
 return {solo,flex:{...solo,queue:440,basis:"FLEX",pairs:[],option:{...option,key:"FLEX_COACH",pairKeys:[],late:{score:null,coverage:0},confidence:"INSUFFICIENT",dimensions:Object.fromEntries(Object.keys(option.dimensions).map(k=>[k,{score:null,coverage:0}])),ratings:Object.fromEntries(Object.keys(option.ratings).map(k=>[k,{score:null,coverage:0}]))},flexEvidence:report,coachNote:"HLV chủ động chọn đội hình đủ vai trò."},assignments};
}
it("keeps legacy Solo snapshots valid and accepts explicit queue440 Flex evidence",()=>{
 const s=snapshots();
 expect(confirmationSchema.parse(s.solo).queue).toBe(420);
 expect(confirmationSchema.parse(s.flex)).toMatchObject({queue:440,basis:"FLEX",pairs:[],flexEvidence:{games:0}});
});
it("rejects mixed evidence, fake Solo pairs and invalid starter/bench sets",()=>{
 const {solo,flex}=snapshots();
 for(const c of [{...flex,basis:"SOLO"},{...flex,flexEvidence:undefined},{...flex,coachNote:undefined},
  {...flex,limit:50},{...solo,pairs:[]},{...solo,flexEvidence:flex.flexEvidence},
  {...flex,option:{...flex.option,bench:flex.option.starters.TOP}}])expect(confirmationSchema.safeParse(c).success).toBe(false);
});
it("validates full five-lane request and rejects trusted-score injection",()=>{
 const {assignments}=snapshots(),ids=assignments.map(a=>({...a,id:crypto.randomUUID()}));
 const data={source:"RIOT",patch:null,expectedRevision:0,asOf:"2026-12-14T00:00:00.000Z",assignments:ids,evidenceDigest:"a".repeat(64)};
 expect(flexConfirmInput.safeParse(data).success).toBe(true);
 for(const assignments of [ids.slice(0,4),[...ids.slice(0,4),ids[0]],ids.map(a=>({...a,role:"TOP"}))])
  expect(flexConfirmInput.safeParse({...data,assignments}).success).toBe(false);
 expect(flexConfirmInput.safeParse({...data,flexEvidence:{games:20}}).success).toBe(false);
 expect(flexConfirmInput.safeParse({...data,coachNote:"Valid length but\0invalid"}).success).toBe(false);
});
it("normalizes report JSON key order before digest comparison, including DB JSONB roundtrip",async()=>{
 const {flex}=snapshots();
 const shuffle=(v:unknown):unknown=>Array.isArray(v)?v.map(shuffle):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).reverse().map(([k,x])=>[k,shuffle(x)])):v;
 expect(await evidenceDigest(sharedReportSchema.parse(flex.flexEvidence))).toBe(await evidenceDigest(sharedReportSchema.parse(shuffle(flex.flexEvidence))));
});
