import {flexRules} from "@/config/flex-synergy";
import "server-only";
import type { PrismaClient,Prisma } from "@/generated/prisma/client";
import { matchWindow } from "@/config/match-window";
import { flexContextSchema,type FlexContext } from "@/engines/lineup/flex-types";
import { riotProfileSchema } from "@/integrations/riot/contracts";
import { tournamentContext } from "@/modules/tournaments/contracts";
import { ApiError } from "@/lib/api";
import { activeRoster,homeTeam,sharedGames } from "./evidence";
import type { Filters } from "./contracts";

export class FlexSynergyService{
  constructor(private db:PrismaClient){}
  read(ownerId:string,teamId:string,filters:Filters,preparationId?:string):Promise<FlexContext>{
    return this.db.$transaction(tx=>this.readInTransaction(tx,ownerId,teamId,filters,preparationId),{isolationLevel:"RepeatableRead",timeout:30000});
  }
  async readInTransaction(tx:Prisma.TransactionClient,ownerId:string,teamId:string,filters:Filters,preparationId?:string,cutoff=new Date()):Promise<FlexContext>{
      await homeTeam(tx,ownerId,teamId);
      let registered:string[]|undefined;
      let registration:{playerId:string;membershipId:string;primaryRole:string|null;eligibleRoles:string[]}[]|undefined;
      if(preparationId){
        const prep=await tx.matchupPreparation.findFirst({where:{id:preparationId,ownerId,teamId},select:{tournamentContext:true}});
        if(!prep)throw new ApiError(404,"NOT_FOUND","Không tìm thấy hồ sơ chuẩn bị của đội.");
        if(!prep.tournamentContext)throw new ApiError(409,"LEGACY_PREPARATION","Mở hồ sơ chuẩn bị theo giải để phân tích Flex.");
        registration=tournamentContext.parse(prep.tournamentContext).home.roster;
        registered=registration.map(p=>p.playerId);
      }
      const roster=await activeRoster(tx,ownerId,teamId,registered),asOf=cutoff;
      if(roster.length>6)throw new ApiError(409,"REGISTRATION_REQUIRED","Chọn sáu người trong giải để phân tích Flex.");
      if(registered&&roster.length!==6)throw new ApiError(409,"REGISTRATION_CHANGED","Danh sách đang hoạt động đã thay đổi; tạo hồ sơ chuẩn bị theo đăng ký mới.");
      if(registration?.some(p=>!roster.some(r=>r.playerId===p.playerId&&r.id===p.membershipId&&r.primaryRole===p.primaryRole&&r.eligibleRoles.length===p.eligibleRoles.length&&r.eligibleRoles.every(role=>p.eligibleRoles.includes(role)))))
        throw new ApiError(409,"REGISTRATION_CHANGED","Vai trò hoặc thành viên đã đổi; dùng hồ sơ theo đăng ký mới.");
      const accounts=await tx.player.findMany({where:{ownerId,id:{in:roster.map(r=>r.playerId)}},
        select:{id:true,gameName:true,tagLine:true,riotProfile:true}});
      const members:FlexContext["members"]=[];

      for(const r of roster){
        const account=accounts.find(p=>p.id===r.playerId)!;
        const snapshot=riotProfileSchema.safeParse(account.riotProfile);
        const member:FlexContext["members"][number]={identity:{gameName:account.gameName,tagLine:account.tagLine,
          profileIconId:snapshot.success?snapshot.data.profileIconId??null:null,summonerLevel:snapshot.success?snapshot.data.summonerLevel:null},id:r.playerId,name:r.player.displayName,membershipId:r.id,primaryRole:r.primaryRole!,eligibleRoles:r.eligibleRoles,profiles:{}};
        members.push(member);
      }
      const games=await sharedGames(tx,ownerId,teamId,filters,asOf,440,members.map(m=>m.id));
      return flexContextSchema.parse({version:flexRules.version,queue:440,limit:matchWindow,...filters,asOf:asOf.toISOString(),members,games});
  }
}
