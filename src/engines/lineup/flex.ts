import {flexRules} from "@/config/flex-synergy";
import { matchWindow } from "@/config/match-window";
import { recencyWeight,round,sampleConfidence } from "@/engines/player/math";
import { pairScore } from "./synergy";
import type { FlexContext,FlexAssignment,GroupReport } from "./flex-types";

const {minimumCoverage}=flexRules;
function canonical(group:FlexAssignment[]){return [...group].sort((a,b)=>a.id.localeCompare(b.id));}
const groupKey=(group:FlexAssignment[])=>canonical(group).map(p=>p.id+":"+p.role).join("/");
export function flexGroup(ctx:FlexContext,left:FlexAssignment[],right:FlexAssignment[]):GroupReport{
  const members=[...left,...right],cutoff=Date.parse(ctx.asOf);
  if(ctx.queue!==440||ctx.limit!==matchWindow||!Number.isFinite(cutoff)||!left.length||!right.length||members.length>flexRules.maximumPlayers||
    new Set(members.map(m=>m.id)).size!==members.length||new Set(members.map(m=>m.role)).size!==members.length||
    members.some(p=>!ctx.members.some(m=>m.id===p.id&&m.eligibleRoles.includes(p.role))))
    throw new RangeError("Invalid Flex groups: choose two disjoint groups with2–5 unique players and roles.");
  const a=canonical(left),b=canonical(right),union=[...a,...b],ids=new Set<string>();
  const key=[groupKey(a),groupKey(b)].sort().join("|");
  let wins=0,results=0,recency=0;
  const kills={joint:0,total:0},objectives={joint:0,total:0};
  const contributions=union.map(p=>({id:p.id,kills:0,objectives:0}));
  const games=[...ctx.games].sort((x,y)=>y.at.localeCompare(x.at)||x.id.localeCompare(y.id));
  for(const g of games){
    if(ids.size===matchWindow)break;
    const at=Date.parse(g.at),end=Date.parse(g.endedAt);
    if(ids.has(g.id)||!Number.isFinite(at)||!Number.isFinite(end)||end>cutoff||at>end)continue;
    const slots=union.map(p=>g.slots.filter(s=>s.id===p.id&&s.role===p.role));
    if(slots.some(s=>s.length!==1)||union.some(p=>g.slots.filter(s=>s.id===p.id).length!==1))continue;
    const chosen=slots.map(s=>s[0]),side=chosen[0].side;
    if(chosen.some(s=>s.side!==side)||new Set(chosen.map(s=>s.slot)).size!==chosen.length)continue;
    ids.add(g.id);recency+=recencyWeight(g.at,cutoff);
    if(g.winner!==null){results++;if(g.winner===side)wins++;}
    const allied=new Set(g.slots.filter(s=>s.side===side).map(s=>s.slot));
    const leftSlots=new Set(chosen.slice(0,a.length).map(s=>s.slot)),rightSlots=new Set(chosen.slice(a.length).map(s=>s.slot));
    for(const event of g.credits){
      if(!allied.has(event.killer)||event.assists.some(s=>!allied.has(s)))continue;
      const credited=new Set([event.killer,...event.assists]),tally=event.kind==="kills"?kills:objectives;
      tally.total++;
      if([...leftSlots].some(s=>credited.has(s))&&[...rightSlots].some(s=>credited.has(s)))tally.joint++;
      chosen.forEach((slot,i)=>{if(credited.has(slot.slot))contributions[i][event.kind]++;});
    }
  }
  const parts=[
    {value:results?100*(wins+5)/(results+10):null,weight:flexRules.observedWeights.result},
    {value:kills.total?100*kills.joint/kills.total:null,weight:flexRules.observedWeights.kills},
    {value:objectives.total?100*objectives.joint/objectives.total:null,weight:flexRules.observedWeights.objectives},
  ];
  const observedCoverage=parts.reduce((sum,p)=>sum+(p.value===null?0:p.weight),0)/100;
  const observed=observedCoverage>=minimumCoverage?round(parts.reduce((sum,p)=>sum+(p.value??0)*p.weight,0)/(observedCoverage*100)):null;
  const predictionMember=(id:string)=>{
    const member=ctx.members.find(m=>m.id===id)!;
    return {...member,profiles:Object.fromEntries(Object.entries(member.profiles).filter(([,p])=>p&&p.limit<=matchWindow&&p.patch===ctx.patch&&Number.isFinite(Date.parse(p.asOf))&&Date.parse(p.asOf)<=cutoff))};
  };
  const predictions=a.flatMap(x=>b.map(y=>pairScore(predictionMember(x.id),x.role,predictionMember(y.id),y.role,[]).predicted)).filter((s):s is number=>s!==null);
  const predictedCoverage=predictions.length/(a.length*b.length);
  const predicted=predictedCoverage>=minimumCoverage?round(predictions.reduce((s,n)=>s+n,0)/predictions.length):null;
  const alpha=ids.size/(ids.size+flexRules.shrinkage);
  const combined=observed!==null&&predicted!==null?round(alpha*observed+(1-alpha)*predicted):observed??predicted;
  let confidence:GroupReport["confidence"]=observed===null?(predicted===null?"INSUFFICIENT":"LOW"):sampleConfidence(ids.size);
  const levels=["INSUFFICIENT","LOW","MEDIUM","HIGH"] as const;
  if(observed!==null&&(observedCoverage<.8||(ids.size&&recency/ids.size<.5)))confidence=levels[Math.max(0,levels.indexOf(confidence)-1)];
  return {key,left:a,right:b,games:ids.size,matchIds:[...ids],wins,results,kills,objectives,contributions:contributions.sort((x,y)=>x.id.localeCompare(y.id)),
    observed,predicted,combined,observedCoverage:round(observedCoverage),predictedCoverage:round(predictedCoverage),alpha:round(alpha),
    label:observed!==null?(predicted!==null?"BLENDED":"OBSERVED"):predicted!==null?"PREDICTED":"INSUFFICIENT",confidence};
}
function combinations<T>(items:T[],size:number):T[][]{
  if(size===0)return [[]];
  return items.flatMap((item,i)=>combinations(items.slice(i+1),size-1).map(rest=>[item,...rest]));
}
export function flexGroups(ctx:FlexContext,assignments:FlexAssignment[],leftSize:number,rightSize:number):GroupReport[]{
  if(!Number.isInteger(leftSize)||!Number.isInteger(rightSize)||leftSize<1||rightSize<1||leftSize+rightSize>flexRules.maximumPlayers||
    assignments.length>6||new Set(assignments.map(p=>p.id)).size!==assignments.length||
    assignments.some(p=>!ctx.members.some(m=>m.id===p.id&&m.eligibleRoles.includes(p.role))))throw new RangeError("Invalid Flex format or assignments");
  const result:GroupReport[]=[],seen=new Set<string>();
  for(const left of combinations(assignments,leftSize)){
    const remaining=assignments.filter(p=>!left.some(q=>p.id===q.id));
    for(const right of combinations(remaining,rightSize)){
      if(new Set([...left,...right].map(p=>p.role)).size!==leftSize+rightSize)continue;
      const report=flexGroup(ctx,left,right);
      if(!seen.has(report.key)){seen.add(report.key);result.push(report);}
    }
  }
  return result.sort((a,b)=>(b.combined??-1)-(a.combined??-1)||b.games-a.games||a.key.localeCompare(b.key));
}
