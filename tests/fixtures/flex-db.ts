import type { PrismaClient,Prisma } from "../../src/generated/prisma/client";
// Explicit offline DEMO fixture. Only pass the isolated test DB and a fresh fixture owner.
export async function seedFlexMatches(db:PrismaClient,ownerId:string,count=12){
 const originals=await db.match.findMany({where:{ownerId,source:"DEMO",queueId:420,externalMatchId:{startsWith:"M05_"}},include:{participants:true,timeline:true},orderBy:{externalMatchId:"asc"}});
 if(!originals.length)throw new Error("Seed labeled lineup fixture first");
 const ids:string[]=[];
 for(let i=0;i<count;i++){
  const original=originals[count>12?0:i%originals.length];
  const match=await db.match.create({data:{ownerId,externalMatchId:"FLEX_FIXTURE_"+i,source:"DEMO",queueId:440,patch:original.patch,
   playedAt:count>12?new Date(Date.now()-(i+1)*3600000):original.playedAt,durationSeconds:original.durationSeconds,winningSide:original.winningSide}});
  await db.matchParticipant.createMany({data:original.participants.map(p=>({ownerId,matchId:match.id,playerId:p.playerId,externalPuuid:p.externalPuuid,
   participantSlot:p.participantSlot,championId:p.championId,role:p.role,side:p.side,stats:p.stats as Prisma.InputJsonValue}))});
  if(original.timeline)await db.matchTimeline.create({data:{matchId:match.id,status:original.timeline.status,payload:original.timeline.payload as Prisma.InputJsonValue,fetchedAt:new Date()}});
  ids.push(match.id);
 }
 return ids;
}
