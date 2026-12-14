import "dotenv/config";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { testDatabaseUrl } from "../database";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { TournamentService } from "@/modules/tournaments/service";
import { AccountService } from "@/modules/auth/accounts";
import { resourceOwner, type Actor } from "@/modules/auth/authorization";
import { LineupService } from "@/modules/lineups/service";
import { DraftService } from "@/modules/drafts/service";
import { SeriesService } from "@/modules/series/service";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import type { TournamentRules } from "@/modules/tournaments/contracts";
import * as passwords from "@/modules/auth/password";
import { login } from "@/modules/auth/session";
vi.mock("server-only",()=>({}));
vi.mock("@/lib/db",()=>({getDb:()=>db}));
const db=new PrismaClient({adapter:new PrismaPg({connectionString:testDatabaseUrl()})});
const service=new TournamentService(db),accounts=new AccountService(db),lineups=new LineupService(db);
const owners:string[]=[],tournaments:string[]=[];
let admin:Actor,user:Actor,other:Actor,team:string,away:string,players:string[],enemies:string[];
const free: TournamentRules={bestOf:3,draftMode:"STANDARD",rankMode:"FREE",queueId:420,minRank:{tier:"IRON",division:"IV"},maxRank:{tier:"CHALLENGER",division:"I"}};
async function create(rules=free){const t=await service.create(admin,{name:"R01 fixture",rules});tournaments.push(t.id);return t;}
async function enroll(id:string){await service.register(user,id,{teamId:team,playerIds:players,expectedRevision:-1});await service.register(other,id,{teamId:away,playerIds:enemies,expectedRevision:-1});}
beforeAll(async()=>{
  for(const role of ["ADMIN","USER","USER"] as const){const a=await db.user.create({data:{email:crypto.randomUUID()+"@example.test",passwordHash:"disabled",role,isDemo:true}});owners.push(a.id);}
  admin={id:owners[0],role:"ADMIN"};user={id:owners[1],role:"USER"};other={id:owners[2],role:"USER"};
  team=(await db.team.create({data:{ownerId:user.id,name:"R01 home",kind:"HOME",region:"VN"}})).id;
  away=(await db.team.create({data:{ownerId:other.id,name:"R01 away",kind:"HOME",region:"VN"}})).id;
  players=await seedLineupDemo(db,user.id,team);enemies=await seedLineupDemo(db,other.id,away);
},30000);
afterAll(async()=>{try{await removeLineupFixtures(db,owners);await db.tournament.deleteMany({where:{id:{in:tournaments}}});}finally{await db.$disconnect();}});
it("only Admin manages accounts/rules; last active Admin is protected and sessions are revoked",async()=>{
  await expect(async()=>service.create(user,{name:"denied",rules:free})).rejects.toMatchObject({status:403});
  expect(()=>accounts.list(user)).toThrow();
  await expect(accounts.change(admin,admin.id,{expectedRole:"ADMIN",role:"USER",disabled:false})).rejects.toMatchObject({code:"LAST_ADMIN"});
  await db.session.create({data:{userId:other.id,tokenHash:"a".repeat(64),expiresAt:new Date(Date.now()+60000)}});
  await accounts.change(admin,other.id,{expectedRole:"USER",role:"USER",disabled:true});
  expect(await db.session.count({where:{userId:other.id}})).toBe(0);
  await accounts.change(admin,other.id,{expectedRole:"USER",role:"USER",disabled:false});
});
it("shares public team/player evidence and sync while rejecting foreign metadata/private plan mutations",async()=>{
  expect(await resourceOwner(user,"team",away,"read")).toBe(other.id);
  expect(await resourceOwner(user,"player",enemies[0],"sync")).toBe(other.id);
  await expect(resourceOwner(user,"team",away,"write")).rejects.toMatchObject({status:404});
  await expect(resourceOwner(user,"player",enemies[0],"write")).rejects.toMatchObject({status:404});
  expect(await resourceOwner(admin,"player",enemies[0],"write")).toBe(other.id);
});
it("supports >6 managed members but registration accepts only six own active players and serializes competing writes",async()=>{
  const extra=await db.player.create({data:{ownerId:user.id,displayName:"Seventh",gameName:"fixture",tagLine:"7",platform:"VN2"}});
  await db.teamRoster.create({data:{ownerId:user.id,teamId:team,teamKind:"HOME",playerId:extra.id,homeSlot:7,primaryRole:"TOP",eligibleRoles:["TOP"]}});
  const t=await create();
  await expect(service.register(user,t.id,{teamId:away,playerIds:enemies,expectedRevision:-1})).rejects.toMatchObject({status:404});
  await expect(service.register(user,t.id,{teamId:team,playerIds:[...players.slice(1),enemies[0]],expectedRevision:-1})).rejects.toMatchObject({code:"REGISTRATION_ROSTER"});
  const writes=await Promise.allSettled([1,2].map(()=>service.register(user,t.id,{teamId:team,playerIds:players,expectedRevision:-1})));
  expect(writes.filter((r)=>r.status==="fulfilled")).toHaveLength(1);
  expect(writes.find((r)=>r.status==="rejected")).toMatchObject({reason:{code:"STALE_REGISTRATION"}});
  expect(await db.teamRoster.count({where:{teamId:team,activeTo:null}})).toBe(7);
  const entry=(await service.read(t.id)).entries[0];
  await expect(db.tournamentEntry.update({where:{id:entry.id},data:{roster:[...entry.roster.slice(1),{...entry.roster[0],playerId:enemies[0]}]}})).rejects.toThrow();
  expect((await service.read(t.id)).entries[0].roster.map((p)=>p.playerId).sort()).toEqual([...players].sort());
});
it("bounds rank using verified snapshots, freezes rank on registration and requires re-registration after rule changes",async()=>{
  const t=await create({...free,rankMode:"BOUNDED",minRank:{tier:"GOLD",division:"IV"},maxRank:{tier:"GOLD",division:"I"}});
  await expect(service.register(user,t.id,{teamId:team,playerIds:players,expectedRevision:-1})).rejects.toMatchObject({code:"RANK_INELIGIBLE"});
  const soloRank={platform:"VN2",fetchedAt:new Date().toISOString(),entry:{queueType:"RANKED_SOLO_5x5",tier:"GOLD",rank:"II",leaguePoints:10,wins:1,losses:1}};
  await db.player.updateMany({where:{id:{in:players}},data:{soloRank}});
  const e=await service.register(user,t.id,{teamId:team,playerIds:players,expectedRevision:-1});
  await db.player.updateMany({where:{id:{in:players}},data:{soloRank:{...soloRank,entry:{...soloRank.entry,tier:"DIAMOND"}}}});
  expect((await service.read(t.id)).entries[0].roster[0].rank?.entry?.tier).toBe("GOLD");
  expect(e.ruleVersion).toBe(0);
  await service.change(admin,t.id,{name:t.name,rules:free,expectedRevision:0});
  await service.register(other,t.id,{teamId:away,playerIds:enemies,expectedRevision:-1});
  await expect(lineups.create(user.id,{teamId:team,opponentId:away,tournamentId:t.id})).rejects.toMatchObject({code:"STALE_REGISTRATION"});
});
it("requires tournament registrations, limits lineup to the registered six, and preserves rules across admin edits",async()=>{
  await expect(lineups.create(user.id,{teamId:team,opponentId:away})).rejects.toMatchObject({code:"TOURNAMENT_REQUIRED"});
  const t=await create();await enroll(t.id);
  const p=await lineups.create(user.id,{teamId:team,opponentId:away,tournamentId:t.id});
  await expect(resourceOwner(other,"preparation",p.id,"read")).rejects.toMatchObject({status:404});
  await lineups.generate(user.id,p.id,{source:"DEMO",patch:null,expectedRevision:0,locks:{}});
  const view=await lineups.read(user.id,p.id);expect(view.context?.members.map((m)=>m.id).sort()).toEqual([...players].sort());
  await lineups.confirm(user.id,view.options[0].id,1);
  await service.change(admin,t.id,{name:"Edited",rules:{...free,bestOf:1},expectedRevision:0});
  expect((await lineups.read(user.id,p.id)).tournament?.rules.bestOf).toBe(3);
  const drafts=new DraftService(db),series=new SeriesService(db);
  await expect(series.create(user.id,p.id,3)).rejects.toMatchObject({code:"TOURNAMENT_SERIES_RULE"});
  await expect(drafts.create(user.id,p.id,"BLUE",undefined,4)).rejects.toMatchObject({code:"TOURNAMENT_GAME"});
  expect((await drafts.create(user.id,p.id,"BLUE",undefined,3)).id).toBeTruthy();
  await expect(db.matchupPreparation.update({where:{id:p.id},data:{tournamentContext:{}}})).rejects.toThrow();
});
it("enforces Fearless tournament BO and never permits a Standard bypass",async()=>{
  const t=await create({...free,bestOf:1,draftMode:"FEARLESS"});await enroll(t.id);
  const p=await lineups.create(user.id,{teamId:team,opponentId:away,tournamentId:t.id});
  await lineups.generate(user.id,p.id,{source:"DEMO",patch:null,expectedRevision:0,locks:{}});
  await lineups.confirm(user.id,(await lineups.read(user.id,p.id)).options[0].id,1);
  const drafts=new DraftService(db),series=new SeriesService(db);
  await expect(drafts.create(user.id,p.id,"BLUE")).rejects.toMatchObject({code:"TOURNAMENT_DRAFT_RULE"});
  await expect(series.create(user.id,p.id,3)).rejects.toMatchObject({code:"TOURNAMENT_SERIES_RULE"});
  const s=await series.create(user.id,p.id,1);
  await expect(drafts.create(user.id,p.id,"BLUE",{id:s.id,gameNumber:2,expectedRevision:0})).rejects.toMatchObject({code:"TOURNAMENT_GAME"});
  expect((await drafts.create(user.id,p.id,"BLUE",{id:s.id,gameNumber:1,expectedRevision:0})).series?.bestOf).toBe(1);
});
it("rejects a stale password verification after Admin reset without minting a new session",async()=>{
  const password=crypto.randomUUID(),account=await accounts.create(admin,{email:crypto.randomUUID()+"@example.test",password,role:"USER"});owners.push(account.id);
  const original=passwords.verifyPassword;
  let entered!:()=>void,resume!:()=>void;
  const started=new Promise<void>((resolve)=>{entered=resolve;}),barrier=new Promise<void>((resolve)=>{resume=resolve;});
  const spy=vi.spyOn(passwords,"verifyPassword").mockImplementation(async(...args)=>{const valid=await original(...args);entered();await barrier;return valid;});
  try {
    const pending=login({email:account.email,password});await started;
    await accounts.change(admin,account.id,{expectedRole:"USER",role:"USER",disabled:false,password:crypto.randomUUID()});
    resume();
    const outcome=await pending.then(()=>({accepted:true,code:null}),error=>({accepted:false,code:error.code}));
    expect(outcome).toEqual({accepted:false,code:"INVALID_CREDENTIALS"});
    expect(await db.session.count({where:{userId:account.id}})).toBe(0);
  } finally {resume();spy.mockRestore();}
},15000);
it("rejects stale Admin authority when an account creation resumes after demotion",async()=>{
  const actor=await accounts.create(admin,{email:crypto.randomUUID()+"@example.test",password:crypto.randomUUID(),role:"ADMIN"});owners.push(actor.id);
  const original=passwords.hashPassword,email=crypto.randomUUID()+"@example.test";
  let entered!:()=>void,resume!:()=>void;
  const started=new Promise<void>((resolve)=>{entered=resolve;}),barrier=new Promise<void>((resolve)=>{resume=resolve;});
  const spy=vi.spyOn(passwords,"hashPassword").mockImplementation(async(...args)=>{const hash=await original(...args);entered();await barrier;return hash;});
  try {
    const pending=accounts.create({id:actor.id,role:"ADMIN"},{email,password:crypto.randomUUID(),role:"ADMIN"});await started;
    await accounts.change(admin,actor.id,{expectedRole:"ADMIN",role:"USER",disabled:false});
    resume();const [result]=await Promise.allSettled([pending]);
    if(result.status==="fulfilled")owners.push(result.value.id);
    expect(result).toMatchObject({status:"rejected",reason:{code:"FORBIDDEN"}});
    expect(await db.user.count({where:{email}})).toBe(0);
  } finally {resume();spy.mockRestore();}
},15000);
it("serializes concurrent self-demotions so one active Admin always remains",async()=>{
  const extra=await accounts.create(admin,{email:crypto.randomUUID()+"@example.test",password:crypto.randomUUID(),role:"ADMIN"});owners.push(extra.id);
  const results=await Promise.allSettled([admin,{id:extra.id,role:"ADMIN" as const}].map((actor)=>accounts.change(actor,actor.id,{expectedRole:"ADMIN",role:"USER",disabled:false})));
  expect(results.filter((r)=>r.status==="fulfilled")).toHaveLength(1);
  expect(results.find((r)=>r.status==="rejected")).toMatchObject({reason:{code:"LAST_ADMIN"}});
  expect(await db.user.count({where:{id:{in:[admin.id,extra.id]},role:"ADMIN",disabled:false}})).toBe(1);
});
