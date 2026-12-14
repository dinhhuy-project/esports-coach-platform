import type { PrismaClient } from "../../src/generated/prisma/client";
import type { TournamentRules } from "../../src/modules/tournaments/contracts";
import { storedRank } from "../../src/integrations/riot/contracts";

// Test setup only, never a production route or a bypass in application services.
// Creates valid registration snapshots so pre-existing domain tests keep their focus.
export const fixtureRules: TournamentRules = {bestOf:3,draftMode:"STANDARD",rankMode:"FREE",queueId:420,minRank:{tier:"IRON",division:"IV"},maxRank:{tier:"CHALLENGER",division:"I"}};
export async function fixtureTournament(db:PrismaClient,ownerId:string,teamId:string,opponentId?:string|null,rules:Partial<TournamentRules>={}) {
  if(!opponentId) opponentId=(await db.team.create({data:{ownerId,kind:"OPPONENT",name:"Đối thủ · FIXTURE",region:"VN"}})).id;
  const tournament=await db.tournament.create({data:{name:"FIXTURE "+ownerId,rules:{...fixtureRules,...rules}}});
  for(const id of [teamId,opponentId]) {
    const team=await db.team.findUniqueOrThrow({where:{id}});
    let members=await db.teamRoster.findMany({where:{teamId:id,activeTo:null},include:{player:true},orderBy:{homeSlot:"asc"}});
    for(let i=members.length;i<6;i++) {
      const player=await db.player.create({data:{ownerId:team.ownerId,displayName:"Tuyển thủ đăng ký · FIXTURE "+i,gameName:"FIXTURE",tagLine:crypto.randomUUID(),platform:"VN2"}});
      await db.teamRoster.create({data:{ownerId:team.ownerId,teamId:id,teamKind:team.kind,playerId:player.id,homeSlot:team.kind==="HOME"?i+1:null,primaryRole:team.kind==="HOME"?"TOP":null,eligibleRoles:team.kind==="HOME"?["TOP"]:[]}});
    }
    members=await db.teamRoster.findMany({where:{teamId:id,activeTo:null},include:{player:true},orderBy:{homeSlot:"asc"},take:6});
    await db.tournamentEntry.create({data:{ownerId:team.ownerId,teamId:id,kind:team.kind,tournamentId:tournament.id,ruleVersion:0,roster:members.map((m)=>{
      const rank=storedRank.safeParse(m.player.soloRank);
      return {playerId:m.playerId,membershipId:m.id,name:m.player.displayName,primaryRole:m.primaryRole,eligibleRoles:m.eligibleRoles,rank:rank.success?rank.data:null};
    })}});
  }
  return {teamId,opponentId,tournamentId:tournament.id};
}

export async function fixturePreparationData(db:PrismaClient,ownerId:string,teamId:string,opponentId?:string|null,rules:Partial<TournamentRules>={}) {
  const input=await fixtureTournament(db,ownerId,teamId,opponentId,rules);
  const tournament=await db.tournament.findUniqueOrThrow({where:{id:input.tournamentId},include:{entries:true}});
  const home=tournament.entries.find((e)=>e.teamId===teamId)!,away=tournament.entries.find((e)=>e.teamId===input.opponentId)!;
  return {...input,ownerId,registrationId:home.id,opponentRegistrationId:away.id,tournamentContext:{
    tournamentId:tournament.id,name:tournament.name,ruleVersion:tournament.revision,rules:{...fixtureRules,...rules},
    home:{id:home.id,revision:0,roster:home.roster},away:{id:away.id,revision:0,roster:away.roster},
  }};
}
