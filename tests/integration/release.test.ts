import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { afterAll, expect, it, vi } from "vitest";
import { seedReleaseDemo } from "../../prisma/release-demo";
import { seedDemo } from "../../prisma/demo";
import { runNextBatch } from "@/modules/sync/worker";
import { SyncService } from "@/modules/sync/service";
import { fixtureSource } from "../fixtures/riot";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({connectionString:testDatabaseUrl()}) });
const owners: string[] = [];
afterAll(async () => { try { await removeLineupFixtures(db, owners); } finally { await db.$disconnect(); } });

it("seeds an offline six-player flex roster and opponent repeatedly without substituting RIOT records", async () => {
  const email = crypto.randomUUID()+"@example.test", password = crypto.randomUUID();
  const home = await seedDemo(db, email, password); owners.push(home.coachId);
  const first = await seedReleaseDemo(db, email, password);
  const count = await db.match.count({where:{ownerId:home.coachId}});
  const repeated = await seedReleaseDemo(db, email, password);
  expect(first).toMatchObject({source:"DEMO",homePlayers:6,opponentPlayers:6});
  expect(repeated.feasible).toBe(first.feasible);
  expect(repeated.baseline.roles).toEqual(first.baseline.roles);
  expect(await db.match.count({where:{ownerId:home.coachId}})).toBe(count);
  expect(await db.match.count({where:{ownerId:home.coachId,source:"RIOT"}})).toBe(0);
  expect(await db.teamRoster.count({where:{teamId:home.teamId,activeTo:null}})).toBe(6);
  expect(await db.playerRoleProfile.count({where:{ownerId:home.coachId}})).toBe(120);
}, 60000);

it("worker respects due times, recovers expired leases, survives competing claims and does not retry failed jobs", async () => {
  const email = crypto.randomUUID()+"@example.test", password = crypto.randomUUID();
  const home = await seedDemo(db, email, password); owners.push(home.coachId);
  const player = await db.player.create({data:{ownerId:home.coachId,displayName:"Worker fixture",gameName:"Worker",tagLine:"VN",platform:"VN2"}});
  const fixture = fixtureSource(), source = { ...fixture, account: vi.fn(fixture.account) }, service = new SyncService(db, source);
  const job = await service.create(home.coachId, player.id, 20);
  await db.syncJob.update({where:{id:job.id},data:{status:"PAUSED",retryAt:new Date(Date.now()+60000)}});
  expect(await runNextBatch(db,service,new Date(),home.coachId)).toBeNull();
  expect(source.account).not.toHaveBeenCalled();
  await db.syncJob.update({where:{id:job.id},data:{status:"RUNNING",leaseToken:crypto.randomUUID(),leaseUntil:new Date(Date.now()-1000)}});
  let resume!: () => void;
  const barrier = new Promise<void>((resolve) => { resume = resolve; });
  source.account.mockImplementation(async (...args) => { await barrier; return fixture.account(...args); });
  const first = runNextBatch(db,service,new Date(),home.coachId);
  await vi.waitFor(() => expect(source.account).toHaveBeenCalled());
  expect(await runNextBatch(db,service,new Date(),home.coachId)).toBeNull();
  resume();
  expect(await first).not.toBeNull();
  for (let i=0;i<5;i++) { if (!(await runNextBatch(db,service,new Date(),home.coachId))) break; }
  const saved = await db.syncJob.findUniqueOrThrow({where:{id:job.id}});
  expect(["COMPLETED","PARTIAL"]).toContain(saved.status);
  expect(await db.playerRoleProfile.count({where:{playerId:player.id,source:"RIOT",queueId:420}})).toBe(5);
  await db.syncJob.update({where:{id:job.id},data:{status:"FAILED",errorCode:"RIOT_403"}});
  const calls = source.account.mock.calls.length;
  expect(await runNextBatch(db,service,new Date(),home.coachId)).toBeNull();
  expect(source.account).toHaveBeenCalledTimes(calls);
}, 30000);
