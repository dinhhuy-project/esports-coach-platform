import type {FlexContext,FlexAssignment} from "./flex-types";
import {round,sampleConfidence} from "@/engines/player/math";
export const sharedReportVersion="flex-shared-1.0.0";
type Game=FlexContext["games"][number];
type Slot=Game["slots"][number];
export type Metric={value:number|null;games:number};
const mean=(values:(number|null|undefined)[]):Metric=>{
 const known=values.filter((v):v is number=>v!==null&&v!==undefined&&Number.isFinite(v));
 return {value:known.length?round(known.reduce((a,b)=>a+b,0)/known.length):null,games:known.length};
};
function rate(rows:{slot:Slot;duration:number}[],value:(p:Slot)=>number|null|undefined):Metric{
 const valid=rows.flatMap(r=>{const n=value(r.slot);return n==null?[]:[{n,minutes:r.duration/60}];});
 return {value:valid.length?round(valid.reduce((s,r)=>s+r.n,0)/valid.reduce((s,r)=>s+r.minutes,0)):null,games:valid.length};
}
const sum=(slots:Slot[],value:(p:Slot)=>number|null|undefined)=>{
 const values=slots.map(value);
 return values.some(v=>v==null)?null:(values as number[]).reduce((a,b)=>a+b,0);
};
const share=(n:number|null|undefined,d:number|null):number|null=>n==null||d===null||d<=0||n>d?null:100*n/d;
export function sharedMatchReport(ctx:FlexContext,assignments:FlexAssignment[],exactRoles=false){
 if(ctx.queue!==440||ctx.limit!==20||assignments.length<2||assignments.length>5||
  new Set(assignments.map(p=>p.id)).size!==assignments.length||new Set(assignments.map(p=>p.role)).size!==assignments.length||
  assignments.some(p=>!ctx.members.some(m=>m.id===p.id&&m.eligibleRoles.includes(p.role))))throw new RangeError("Invalid selected Flex lineup");
 const seen=new Set<string>(),cutoff=Date.parse(ctx.asOf);
 if(!Number.isFinite(cutoff))throw new RangeError("Invalid cutoff");
 const matches=[...ctx.games].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.id.localeCompare(b.id)).flatMap(g=>{
  const start=Date.parse(g.at),end=Date.parse(g.endedAt),duration=(end-start)/1000;
  if(seen.has(g.id)||!Number.isFinite(duration)||duration<300||end>cutoff||new Set(g.slots.map(p=>p.slot)).size!==g.slots.length)return [];
  const selected=assignments.map(p=>g.slots.filter(s=>s.id===p.id));
  if(selected.some(s=>s.length!==1))return [];
  const own=selected.map(s=>s[0]),side=own[0].side;
  if(own.some(s=>s.side!==side)||exactRoles&&own.some((s,i)=>s.role!==assignments[i].role))return [];
  seen.add(g.id);
  const allies=g.slots.filter(s=>s.side===side),full=allies.length===5;
  return [{...g,duration,own,side,result:g.winner===null?null:g.winner===side,allies,
   teamKills:full?sum(allies,p=>p.stats?.kills):null,
   teamDamage:full?sum(allies,p=>p.stats?.totalDamageDealtToChampions):null,
   teamGold:full?sum(allies,p=>p.stats?.goldEarned):null}];
 }).slice(0,ctx.limit);
 const players=assignments.map((a,index)=>{
  const rows=matches.map(g=>({slot:g.own[index],duration:g.duration}));
  const complete=rows.filter(r=>r.slot.stats?.kills!=null&&r.slot.stats.deaths!=null&&r.slot.stats.assists!=null);
  const k=sum(complete.map(r=>r.slot),p=>p.stats?.kills)??0,d=sum(complete.map(r=>r.slot),p=>p.stats?.deaths)??0,assists=sum(complete.map(r=>r.slot),p=>p.stats?.assists)??0;
  return {...a,kills:mean(rows.map(r=>r.slot.stats?.kills)),deaths:mean(rows.map(r=>r.slot.stats?.deaths)),assists:mean(rows.map(r=>r.slot.stats?.assists)),
   kda:{value:complete.length?round((k+assists)/Math.max(1,d)):null,games:complete.length},
   dpm:rate(rows,p=>p.stats?.totalDamageDealtToChampions),gpm:rate(rows,p=>p.stats?.goldEarned),
   cspm:rate(rows,p=>p.stats?.totalMinionsKilled==null||p.stats.neutralMinionsKilled==null?null:p.stats.totalMinionsKilled+p.stats.neutralMinionsKilled),
   vspm:rate(rows,p=>p.stats?.visionScore),
   kp:mean(matches.map(g=>{const s=g.own[index].stats;return share(s?.kills==null||s.assists==null?null:s.kills+s.assists,g.teamKills);})),
   damageShare:mean(matches.map(g=>share(g.own[index].stats?.totalDamageDealtToChampions,g.teamDamage))),
  };
 });
 const timelineGames=matches.filter(g=>g.timelineAvailable===true);
 const tally=(kind:"kills"|"objectives")=>{
  let total=0,shared=0,all=0,any=0;
  for(const g of timelineGames){
   const allied=new Set(g.allies.map(s=>s.slot)),chosen=new Set(g.own.map(s=>s.slot));
   for(const event of g.credits.filter(e=>e.kind===kind)){
    if(!allied.has(event.killer)||event.assists.some(s=>!allied.has(s)))continue;
    total++;
    const credited=new Set([event.killer,...event.assists]),count=[...chosen].filter(s=>credited.has(s)).length;
    if(count>=1)any++;if(count>=2)shared++;if(count===chosen.size)all++;
   }
  }
  return {total,any,shared,all,games:timelineGames.length};
 };
 const groupRate=(value:(p:Slot)=>number|null|undefined):Metric=>{
  const known=matches.flatMap(g=>{const n=sum(g.own,value);return n===null?[]:[{n,minutes:g.duration/60}];});
  return {value:known.length?round(known.reduce((s,r)=>s+r.n,0)/known.reduce((s,r)=>s+r.minutes,0)):null,games:known.length};
 };
 const results=matches.filter(g=>g.result!==null),wins=results.filter(g=>g.result).length;
 return {version:sharedReportVersion,source:ctx.source,patch:ctx.patch,asOf:ctx.asOf,exactRoles,
  games:matches.length,wins,losses:results.length-wins,unknownResults:matches.length-results.length,
  winRate:{value:results.length?round(100*wins/results.length):null,games:results.length},
  duration:mean(matches.map(g=>g.duration)),confidence:sampleConfidence(matches.length),players,
  damageShare:mean(matches.map(g=>share(sum(g.own,p=>p.stats?.totalDamageDealtToChampions),g.teamDamage))),
  goldShare:mean(matches.map(g=>share(sum(g.own,p=>p.stats?.goldEarned),g.teamGold))),
  groupDpm:groupRate(p=>p.stats?.totalDamageDealtToChampions),groupGpm:groupRate(p=>p.stats?.goldEarned),
  timelineGames:timelineGames.length,kills:tally("kills"),objectives:tally("objectives"),
  matches:matches.map(g=>({id:g.id,at:g.at,duration:g.duration,result:g.result,roles:g.own.map((p,i)=>({id:assignments[i].id,role:p.role,championId:p.championId??null,stats:p.stats??null}))})),
 };
}
export type SharedMatchReport=ReturnType<typeof sharedMatchReport>;
