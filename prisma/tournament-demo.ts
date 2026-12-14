import type { PrismaClient } from "../src/generated/prisma/client";
import { registeredRoster, tournamentRules } from "../src/modules/tournaments/contracts";
import { storedRank } from "../src/integrations/riot/contracts";

// Trusted, explicitly labeled offline seed. No HTTP route accepts these snapshots.
export async function seedTournamentDemo(db:PrismaClient,ownerId:string,teamId:string,opponentId:string,homeIds:string[],awayIds:string[],draftMode:"STANDARD"|"FEARLESS") {
  return db.$transaction(async(tx)=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ownerId+draftMode},0))`;
    if(!await tx.user.findFirst({where:{id:ownerId,isDemo:true}}))throw new Error("DEMO owner required.");
    const name="Cúp tập luyện DEMO · "+draftMode;
    const old=await tx.tournament.findFirst({where:{name,entries:{some:{ownerId,teamId}}}});
    const rules=tournamentRules.parse({bestOf:3,draftMode,rankMode:"FREE",queueId:420,minRank:{tier:"IRON",division:"IV"},maxRank:{tier:"CHALLENGER",division:"I"}});
    const tournament=old??await tx.tournament.create({data:{name,rules}});
    for(const [id,ids] of [[teamId,homeIds],[opponentId,awayIds]] as const){
      const team=await tx.team.findFirstOrThrow({where:{id,ownerId}});
      const members=await tx.teamRoster.findMany({where:{teamId:id,ownerId,activeTo:null,playerId:{in:[...ids]}},include:{player:true},orderBy:{id:"asc"}});
      const roster=registeredRoster.parse(members.map((m)=>{const rank=storedRank.safeParse(m.player.soloRank);return {playerId:m.playerId,membershipId:m.id,name:m.player.displayName,primaryRole:m.primaryRole,eligibleRoles:m.eligibleRoles,rank:rank.success?rank.data:null};}));
      await tx.tournamentEntry.upsert({where:{tournamentId_teamId:{tournamentId:tournament.id,teamId:id}},update:{},create:{tournamentId:tournament.id,teamId:id,ownerId,kind:team.kind,ruleVersion:tournament.revision,roster}});
    }
    return tournament.id;
  });
}
