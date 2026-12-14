import {it,expect} from "vitest";
import {sharedMatchReport} from "@/engines/lineup/shared-report";
import {flexContextSchema} from "@/engines/lineup/flex-types";
import {flexRules} from "@/config/flex-synergy";
import {statsSchema} from "@/integrations/riot/contracts";
import {squad} from "../fixtures/lineup";
function context(){
 const base=squad(),at="2026-12-06T10:00:00.000Z",endedAt="2026-12-06T10:30:00.000Z";
 return flexContextSchema.parse({...base,version:flexRules.version,queue:440,games:[{id:"shared",at,endedAt,winner:"BLUE",timelineAvailable:true,
  slots:base.members.slice(0,5).map((p,i)=>({id:p.id,slot:i+1,side:"BLUE",role:p.primaryRole,championId:1,
   stats:statsSchema.parse({kills:[4,6,2,3,5][i],deaths:2,assists:[6,4,8,7,5][i],goldEarned:12000,totalDamageDealtToChampions:18000,
    totalMinionsKilled:150,neutralMinionsKilled:30,visionScore:30})})),
  credits:[{kind:"kills",killer:1,assists:[2,3]},{kind:"kills",killer:4,assists:[]},{kind:"objectives",killer:1,assists:[2]}],
 }]});
}
const chosen=(ctx:ReturnType<typeof context>,n=3)=>ctx.members.slice(0,n).map(p=>({id:p.id,role:p.primaryRole}));
it("reports direct same-side2/3/4/5-player samples without subgroup estimates",()=>{
 for(const n of [2,3,4,5]){
  const ctx=context(),report=sharedMatchReport(ctx,chosen(ctx,n));
  expect(report).toMatchObject({games:1,wins:1,losses:0,winRate:{value:100,games:1},duration:{value:1800}});
  expect(report.players).toHaveLength(n);
  expect(report).not.toHaveProperty("predicted");expect(report).not.toHaveProperty("combined");
 }
});
it("calculates known raw metrics and event credits with independent denominators",()=>{
 const ctx=context(),r=sharedMatchReport(ctx,chosen(ctx));
 expect(r.players[0]).toMatchObject({kda:{value:5,games:1},dpm:{value:600},gpm:{value:400},cspm:{value:6},vspm:{value:1},kp:{value:50},damageShare:{value:20}});
 expect(r.groupDpm).toEqual({value:1800,games:1});expect(r.groupGpm).toEqual({value:1200,games:1});
 expect(r.damageShare).toEqual({value:60,games:1});expect(r.goldShare).toEqual({value:60,games:1});
 expect(r.kills).toEqual({total:2,any:1,shared:1,all:1,games:1});
 expect(r.objectives).toEqual({total:1,any:1,shared:1,all:0,games:1});
});
it("counts actual teammates across historical roles unless exact role filtering is requested",()=>{
 const ctx=context();ctx.games[0].slots[0].role=null;
 expect(sharedMatchReport(ctx,chosen(ctx)).games).toBe(1);
 expect(sharedMatchReport(ctx,chosen(ctx),true).games).toBe(0);
});
it("excludes opponents, incomplete groups, duplicate slots, future and short games, deduplicates and caps20",()=>{
 const ctx=context(),original=structuredClone(ctx.games[0]);
 const invalids=Array.from({length:5},()=>structuredClone(original));
 invalids[0].slots[0].side="RED";invalids[1].slots[0].id=null;invalids[2].slots[0].slot=2;
 invalids[3].endedAt="2027-01-01T00:00:00.000Z";invalids[4].endedAt=invalids[4].at;
 for(const g of invalids)expect(sharedMatchReport({...ctx,games:[g]},chosen(ctx)).games).toBe(0);
 ctx.games=[original,original,...Array.from({length:30},(_,i)=>({...original,id:"m"+i}))];
 expect(sharedMatchReport(ctx,chosen(ctx)).games).toBe(20);
 expect(new Set(sharedMatchReport(ctx,chosen(ctx)).matches.map(g=>g.id)).size).toBe(20);
});
it("keeps missing stats/timeline/zero denominators distinct from actual zero metrics",()=>{
 const ctx=context();
 ctx.games[0].slots[0].stats=statsSchema.parse({kills:0,deaths:0,assists:0,visionScore:0});
 let r=sharedMatchReport(ctx,chosen(ctx));
 expect(r.players[0].kda).toEqual({value:0,games:1});
 expect(r.players[0].kp).toEqual({value:0,games:1});
 expect(r.players[0].vspm).toEqual({value:0,games:1});expect(r.players[0].dpm).toEqual({value:null,games:0});
 expect(r.damageShare).toEqual({value:null,games:0});
 ctx.games[0].timelineAvailable=false;
 ctx.games[0].slots.forEach(p=>{p.stats=statsSchema.parse({kills:0});});
 r=sharedMatchReport(ctx,chosen(ctx));
 expect(r.players[0].kp.value).toBeNull();expect(r.kills).toMatchObject({total:0,games:0});
 ctx.games=[];
 expect(sharedMatchReport(ctx,chosen(ctx))).toMatchObject({games:0,winRate:{value:null,games:0}});
});
it("rejects undeclared roles, duplicates, invalid count and reports unknown outcomes separately",()=>{
 const ctx=context(),selection=chosen(ctx);
 for(const invalid of [selection.slice(0,1),[selection[0],selection[0]],selection.map(p=>({...p,role:"SUPPORT" as const}))])
  expect(()=>sharedMatchReport(ctx,invalid)).toThrow(RangeError);
 ctx.games[0].winner=null;
 expect(sharedMatchReport(ctx,selection)).toMatchObject({unknownResults:1,wins:0,losses:0,winRate:{value:null,games:0}});
});
