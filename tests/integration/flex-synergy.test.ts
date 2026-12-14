import "dotenv/config";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "@/generated/prisma/client";
import {expect,it,afterAll,vi} from "vitest";
import {FlexSynergyService} from "@/modules/lineups/flex";
import {LineupService} from "@/modules/lineups/service";
import {sharedMatchReport} from "@/engines/lineup/shared-report";
import {seedLineupDemo} from "../../prisma/lineup-demo";
import {seedFlexMatches} from "../fixtures/flex-db";
import {fixtureTournament} from "../fixtures/tournament-db";
import {removeLineupFixtures} from "../fixtures/lineup-db";
import {testDatabaseUrl} from "../database";
vi.mock("server-only",()=>({}));
const db=new PrismaClient({adapter:new PrismaPg({connectionString:testDatabaseUrl()})});
const owners:string[]=[];
const filters={source:"DEMO" as const,patch:null};
async function workspace(){
 const user=await db.user.create({data:{email:crypto.randomUUID()+"@example.test",passwordHash:"disabled",isDemo:true}});
 owners.push(user.id);
 const team=await db.team.create({data:{ownerId:user.id,kind:"HOME",name:"Flex groups · DEMO",region:"VN"}});
 const players=await seedLineupDemo(db,user.id,team.id);
 return {ownerId:user.id,teamId:team.id,players};
}
afterAll(async()=>{try{await removeLineupFixtures(db,owners);}finally{await db.$disconnect();}});
it("separates queue/source/patch, handles empty Flex and does not write Solo caches or confirmations",async()=>{
 const home=await workspace(),service=new FlexSynergyService(db),solo=new LineupService(db);
 const before=await solo.matrix(home.ownerId,home.teamId,filters);
 const empty=await service.read(home.ownerId,home.teamId,filters);
 expect(empty.games).toEqual([]);expect(empty.queue).toBe(440);
 expect(empty.members.find(m=>m.id===home.players[0])?.identity).toEqual({gameName:"M05 An",tagLine:"DEMO",profileIconId:null,summonerLevel:null});
 // Invalid historical account JSON must remain missing, never invented or treated as level0.
 await db.player.update({where:{id:home.players[0]},data:{riotProfile:{bad:"legacy"}}});
 expect((await service.read(home.ownerId,home.teamId,filters)).members.find(m=>m.id===home.players[0])?.identity?.summonerLevel).toBeNull();
 expect(empty.members.every(m=>Object.keys(m.profiles).length===0)).toBe(true);
 await seedFlexMatches(db,home.ownerId);
 const input=await fixtureTournament(db,home.ownerId,home.teamId),prep=await solo.create(home.ownerId,input);
 await solo.generate(home.ownerId,prep.id,{...filters,expectedRevision:0,locks:{}});
 const options=(await solo.read(home.ownerId,prep.id)).options;
 await solo.confirm(home.ownerId,options[0].id,1);
 const saved=await db.matchupPreparation.findUniqueOrThrow({where:{id:prep.id}});
 const cached=await db.playerSynergy.findMany({where:{ownerId:home.ownerId},orderBy:[{playerA:"asc"},{playerB:"asc"},{roleA:"asc"},{roleB:"asc"}]});
 const ctx=await service.read(home.ownerId,home.teamId,filters,prep.id);
 expect(ctx.games.length).toBe(12);
 expect(ctx.games.every(g=>g.id.startsWith("FLEX_FIXTURE_"))).toBe(true);
 expect(ctx.games.some(g=>g.slots.some(p=>p.stats!==null))).toBe(true);
 const assignments=ctx.members.slice(0,5).map(m=>({id:m.id,role:m.primaryRole}));
 for(const count of [2,3,4,5]){
  const report=sharedMatchReport(ctx,assignments.slice(0,count));
  expect(report.games).toBe(6);expect(report.players).toHaveLength(count);
  expect(report.players[0].gpm.games).toBe(6);
 }
 // Historical roles are descriptive, not eligibility inferred for the current lineup.
 const original=ctx.games[0].slots.find(s=>s.id===assignments[0].id)!;
 original.role=null;
 expect(sharedMatchReport(ctx,assignments).games).toBe(6);
 expect(sharedMatchReport(ctx,assignments,true).games).toBe(5);
 await db.matchParticipant.updateMany({where:{ownerId:home.ownerId,playerId:assignments[0].id,match:{externalMatchId:ctx.games[0].id}},data:{role:null}});
 const unknownRole=await service.read(home.ownerId,home.teamId,filters,prep.id);
 expect(sharedMatchReport(unknownRole,assignments).games).toBe(6);
 expect(sharedMatchReport(unknownRole,assignments,true).games).toBe(5);
 expect((await service.read(home.ownerId,home.teamId,{...filters,source:"RIOT"})).games).toEqual([]);
 expect((await service.read(home.ownerId,home.teamId,{...filters,patch:"99.99"})).games).toEqual([]);
 const after=await solo.matrix(home.ownerId,home.teamId,filters);
 expect(Object.values(after.pairs).map(p=>p.matchIds)).toEqual(Object.values(before.pairs).map(p=>p.matchIds));
 expect(await db.playerSynergy.findMany({where:{ownerId:home.ownerId},orderBy:[{playerA:"asc"},{playerB:"asc"},{roleA:"asc"},{roleB:"asc"}]})).toEqual(cached);
 expect(await db.matchupPreparation.findUniqueOrThrow({where:{id:prep.id}})).toEqual(saved);
},30000);
it("caps each player's Flex window20 and rejects foreign/mismatched preparation or oversized managed roster",async()=>{
 const home=await workspace(),foreign=await workspace(),service=new FlexSynergyService(db),solo=new LineupService(db);
 await seedFlexMatches(db,home.ownerId,35);
 const prep=await solo.create(home.ownerId,await fixtureTournament(db,home.ownerId,home.teamId));
 const otherPrep=await solo.create(foreign.ownerId,await fixtureTournament(db,foreign.ownerId,foreign.teamId));
 const ctx=await service.read(home.ownerId,home.teamId,filters,prep.id);
 expect(ctx.games.length).toBe(20);
 expect(sharedMatchReport(ctx,ctx.members.slice(0,5).map(m=>({id:m.id,role:m.primaryRole}))).games).toBe(20);
 await expect(service.read(foreign.ownerId,home.teamId,filters)).rejects.toMatchObject({status:404});
 await expect(service.read(home.ownerId,home.teamId,filters,otherPrep.id)).rejects.toMatchObject({status:404});
 const extra=await db.player.create({data:{ownerId:home.ownerId,displayName:"Bench7 · DEMO",gameName:"Bench7",tagLine:"DEMO",platform:"VN2"}});
 await db.teamRoster.create({data:{ownerId:home.ownerId,teamId:home.teamId,playerId:extra.id,teamKind:"HOME",homeSlot:7,primaryRole:"TOP",eligibleRoles:["TOP"]}});
 await expect(service.read(home.ownerId,home.teamId,filters)).rejects.toMatchObject({code:"REGISTRATION_REQUIRED"});
 expect((await service.read(home.ownerId,home.teamId,filters,prep.id)).members).toHaveLength(6);
 await db.teamRoster.updateMany({where:{teamId:home.teamId,playerId:home.players[0],activeTo:null},data:{eligibleRoles:["TOP"]}});
 await expect(service.read(home.ownerId,home.teamId,filters,prep.id)).rejects.toMatchObject({code:"REGISTRATION_CHANGED"});
},30000);
