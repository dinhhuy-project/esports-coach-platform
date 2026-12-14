import {expect,it} from "vitest";
import {squad,asOf} from "../fixtures/lineup";
import {roles} from "@/config/player-analytics";
import {flexGroup,flexGroups} from "@/engines/lineup/flex";
import type {FlexContext,FlexAssignment} from "@/engines/lineup/flex-types";
function fixture():FlexContext{
 const members=squad().members;
 return {version:"flex-synergy-1.0.0",queue:440,source:"DEMO",patch:null,limit:20,asOf,members,games:[{
  id:"flex1",at:"2026-12-06T12:00:00.000Z",endedAt:"2026-12-06T12:30:00.000Z",winner:"BLUE",
  slots:roles.map((role,i)=>({slot:i+1,id:members[i].id,role,side:"BLUE" as const})),
  credits:[{kind:"kills",killer:1,assists:[2,3,4,5]},{kind:"objectives",killer:2,assists:[1,3,4,5]}],
 }]};
}
const assignments=(ctx:FlexContext):FlexAssignment[]=>ctx.members.map(m=>({id:m.id,role:m.primaryRole}));
it("supports every split of2–5 same-side players and is symmetric when swapping groups",()=>{
 const ctx=fixture(),all=assignments(ctx);
 for(let total=2;total<=5;total++)for(let n=1;n<total;n++){
  const left=all.slice(0,n),right=all.slice(n,total),a=flexGroup(ctx,left,right),b=flexGroup(ctx,[...right].reverse(),[...left].reverse());
  expect(a).toMatchObject({games:1,wins:1,results:1,label:"BLENDED",kills:{joint:1,total:1},objectives:{joint:1,total:1}});
  expect(a.observed).toBe(86.3636);expect(a.predicted).toBe(65);expect(a.combined).toBe(66.9421);
  for(const k of ["key","observed","predicted","combined","contributions","matchIds"] as const)expect(a[k]).toEqual(b[k]);
 }
});
it("rejects duplicate/overlapping/unknown players, duplicate roles, undeclared roles and groups larger than five",()=>{
 const ctx=fixture(),all=assignments(ctx);
 for(const [left,right] of [[[],[all[0]]],[[all[0]],[all[0]]],[all.slice(0,3),all.slice(3,6)],[[all[0]],[all[5]]],[[{id:"foreign",role:"TOP" as const}],[all[1]]],[[{...all[0],role:"SUPPORT" as const}],[all[1]]]]){
  expect(()=>flexGroup(ctx,left,right)).toThrow(RangeError);
 }
 expect(()=>flexGroups(ctx,all,3,3)).toThrow();
 expect(()=>flexGroups(ctx,[all[0],all[0]],1,1)).toThrow();
});
it("excludes missing, opposing, wrong-role, duplicate-slot and future games, deduplicates and keeps the newest20",()=>{
 const ctx=fixture(),all=assignments(ctx),g=ctx.games[0];
 const good=Array.from({length:25},(_,i)=>({...g,id:"valid"+i,at:new Date(Date.UTC(2026,11,6,0,i)).toISOString()}));
 ctx.games=[
  ...good.reverse(),good[0],
  {...g,id:"opposing",slots:g.slots.map((s,i)=>i===1?{...s,side:"RED" as const}:s)},
  {...g,id:"wrong-role",slots:g.slots.map((s,i)=>i===1?{...s,role:"MID" as const}:s)},
  {...g,id:"missing",slots:g.slots.slice(1)},
  {...g,id:"dup",slots:[...g.slots,g.slots[0]]},
  {...g,id:"future",endedAt:"2026-12-08T00:00:00.000Z"},
 ];
 const result=flexGroup(ctx,[all[0]],[all[1]]);
 expect(result.games).toBe(20);
 expect(result.matchIds).toEqual(Array.from({length:20},(_,i)=>"valid"+(24-i)));
 expect(result.confidence).toBe("MEDIUM");
});
it("retains nulls for missing credits/results/profiles and does not substitute a neutral prior",()=>{
 const ctx=fixture(),all=assignments(ctx);
 ctx.members.forEach(m=>m.profiles={});
 ctx.games[0].credits=[];ctx.games[0].winner=null;
 const empty=flexGroup(ctx,[all[0]],[all[1]]);
 expect(empty).toMatchObject({observed:null,predicted:null,combined:null,label:"INSUFFICIENT",results:0,kills:{joint:0,total:0},observedCoverage:0});
 ctx.games=[];
 ctx.members=squad().members;
 expect(flexGroup(ctx,[all[0]],[all[1]])).toMatchObject({games:0,observed:null,predicted:65,combined:65,label:"PREDICTED",confidence:"LOW"});
 ctx.members[0].profiles.TOP!.asOf="2027-01-01T00:00:00.000Z";
 expect(flexGroup(ctx,[all[0]],[all[1]]).predicted).toBeNull();
});
it("counts only usable allied credits across groups and downgrades sparse/old evidence",()=>{
 const ctx=fixture(),all=assignments(ctx),g=ctx.games[0];
 g.slots.push({slot:6,id:null,role:"TOP",side:"RED"});
 g.credits=[{kind:"kills",killer:1,assists:[]},{kind:"kills",killer:1,assists:[2]},{kind:"kills",killer:1,assists:[6]}];
 const result=flexGroup(ctx,[all[0]],[all[1]]);
 expect(result.kills).toEqual({joint:1,total:2});
 expect(result.objectives).toEqual({joint:0,total:0});
 expect(result.observedCoverage).toBe(.65);
 expect(result.contributions.find(p=>p.id===all[1].id)?.kills).toBe(1);
 ctx.games=Array.from({length:20},(_,i)=>({...g,id:"old"+i,at:"2025-01-01T00:00:00.000Z",endedAt:"2025-01-01T01:00:00.000Z"}));
 expect(flexGroup(ctx,[all[0]],[all[1]]).confidence).toBe("LOW");
});
it("matches an independent bit-mask enumeration oracle and never repeats mirrored equal-size groups",()=>{
 const ctx=fixture(),all=assignments(ctx),oracle=new Set<string>();
 const bits=(mask:number)=>all.filter((_,i)=>mask&(1<<i));
 for(let a=1;a<64;a++)for(let b=1;b<64;b++){
  const left=bits(a),right=bits(b);
  if(a&b||left.length!==2||right.length!==2||new Set([...left,...right].map(p=>p.role)).size!==4)continue;
  const k=[left.map(p=>p.id+":"+p.role).sort().join("/"),right.map(p=>p.id+":"+p.role).sort().join("/")].sort().join("|");
  oracle.add(k);
 }
 const rows=flexGroups(ctx,all,2,2);
 expect(new Set(rows.map(r=>r.key))).toEqual(oracle);
 expect(rows.length).toBe(oracle.size);
});
