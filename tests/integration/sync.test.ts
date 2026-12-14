import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { SyncFault } from "@/integrations/riot/contracts";
import { databaseRateGate } from "@/integrations/riot/rate";
import { SyncService } from "@/modules/sync/service";
import { fixtureChampion, fixtureIds, fixtureSource, sampleMatch, sampleTimeline } from "../fixtures/riot";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const owners: string[] = [];
async function workspace() {
  const { id: ownerId } = await db.user.create({ data: { email: crypto.randomUUID() + "@example.test", passwordHash: "disabled" } });
  owners.push(ownerId);
  const add = (name: string) => db.player.create({ data: { ownerId, displayName: name, gameName: name, tagLine: "VN", platform: "VN2" } });
  return { ownerId, one: await add("One"), two: await add("Two") };
}
afterEach(async () => {
  const where = { ownerId: { in: owners.splice(0) } };
  await db.$transaction([db.matchTimeline.deleteMany({ where: { match: where } }), db.matchParticipant.deleteMany({ where }),
    db.match.deleteMany({ where }), db.syncJob.deleteMany({ where }), db.player.deleteMany({ where }),
    db.user.deleteMany({ where: { id: where.ownerId } })]);
});
afterAll(async () => {
  await db.champion.deleteMany({ where: { id: fixtureChampion, slug: "Fixture" } });
  await db.$disconnect();
});

it("imports once per owner across two linked players, isolates foreign jobs and repairs missing timelines", async () => {
  const { ownerId, one, two } = await workspace(), other = await workspace();
  const source = fixtureSource();
  const missing = vi.spyOn(source, "timeline").mockRejectedValueOnce(new SyncFault("RIOT_404"));
  const service = new SyncService(db, source);
  const jobs = await Promise.all([service.create(ownerId, one.id, 4), service.create(ownerId, one.id, 4)]);
  expect(jobs[0].id).toBe(jobs[1].id);
  const id = jobs[0].id;
  await expect(service.read(other.ownerId, id)).rejects.toMatchObject({ status: 404 });
  await expect(service.run(other.ownerId, id)).rejects.toMatchObject({ status: 404 });
  await expect(service.create(other.ownerId, one.id, 4)).rejects.toMatchObject({ status: 404 });
  expect(await service.run(ownerId, id)).toMatchObject({ status: "PENDING", processed: 2, total: 3, missingTimelines: 1 });
  expect(await service.run(ownerId, id)).toMatchObject({ status: "PARTIAL", stored: 3 });
  expect(await db.matchTimeline.count({ where: { match: { ownerId }, status: "UNAVAILABLE" } })).toBe(1);
  const next = await service.create(ownerId, two.id, 4);
  await service.run(ownerId, next.id);
  expect(await service.run(ownerId, next.id)).toMatchObject({ status: "COMPLETED", stored: 3 });
  expect(await db.match.count({ where: { ownerId } })).toBe(3);
  expect(await db.matchParticipant.count({ where: { ownerId } })).toBe(30);
  for (const p of [one, two]) expect(await db.matchParticipant.count({ where: { ownerId, playerId: p.id } })).toBe(3);
  expect(await db.matchTimeline.count({ where: { match: { ownerId }, status: "AVAILABLE" } })).toBe(3);
  missing.mockRejectedValueOnce(new SyncFault("RIOT_404"));
  const again = await service.create(ownerId, one.id, 1);
  expect(await service.run(ownerId, again.id)).toMatchObject({ status: "COMPLETED", missingTimelines: 0 });
  const foreign = await service.create(other.ownerId, other.one.id, 1);
  await service.run(other.ownerId, foreign.id);
  expect(await db.match.count({ where: { ownerId: other.ownerId } })).toBe(1);
});

it("resumes after a transient failure from the committed match and honors Retry-After", async () => {
  const { ownerId, one } = await workspace();
  const source = fixtureSource(), service = new SyncService(db, source);
  const detail = vi.spyOn(source, "match").mockResolvedValueOnce(sampleMatch(fixtureIds[0])).mockRejectedValueOnce(new SyncFault("RIOT_429", 7000));
  const job = await service.create(ownerId, one.id, 3);
  const before = Date.now();
  const paused = await service.run(ownerId, job.id);
  expect(paused).toMatchObject({ status: "PAUSED", processed: 1, stored: 1, errorCode: "RIOT_429",attempts:0 });
  expect(Date.parse(paused.retryAt!)).toBeGreaterThanOrEqual(before + 10000);
  await expect(service.run(ownerId, job.id, true)).rejects.toMatchObject({ status: 409 });
  await db.syncJob.update({ where: { id: job.id }, data: { retryAt: new Date(0) } });
  expect(await new SyncService(db, source).run(ownerId, job.id)).toMatchObject({ status: "COMPLETED", stored: 3 });
  expect(detail.mock.calls.map(([, id]) => id)).toEqual([fixtureIds[0], fixtureIds[1], fixtureIds[1], fixtureIds[2]]);
});

it("imports a shared match concurrently from two teammates while linking both slots", async () => {
  const { ownerId, one, two } = await workspace();
  const source = fixtureSource(), service = new SyncService(db, source);
  let ready = 0, release!: () => void;
  const both = new Promise<void>((resolve) => { release = resolve; });
  vi.spyOn(source, "timeline").mockImplementation(async (_platform, id) => {
    if (++ready === 2) release();
    await both;
    return sampleTimeline(id);
  });
  const jobs = await Promise.all([one, two].map((p) => service.create(ownerId, p.id, 1)));
  const results = await Promise.all(jobs.map((j) => service.run(ownerId, j.id)));
  expect(results.map((j) => j.status)).toEqual(["COMPLETED", "COMPLETED"]);
  expect(await db.match.count({ where: { ownerId } })).toBe(1);
  expect(await db.matchParticipant.count({ where: { ownerId, playerId: { in: [one.id, two.id] } } })).toBe(2);
});

it("fences a stalled worker after takeover and commits no stale match", async () => {
  const { ownerId, one } = await workspace();
  const source = fixtureSource(), service = new SyncService(db, source);
  let entered!: () => void, release!: () => void;
  const waiting = new Promise<void>((r) => { entered = r; });
  const blocked = new Promise<void>((r) => { release = r; });
  vi.spyOn(source, "timeline").mockImplementationOnce(async (_platform, id) => { entered(); await blocked; return sampleTimeline(id); });
  const job = await service.create(ownerId, one.id, 1);
  const old = service.run(ownerId, job.id);
  try {
    await waiting;
    await expect(service.run(ownerId, job.id)).rejects.toMatchObject({ status: 409 });
    // Emulate a worker outliving its lease (no timer sleeps).
    await db.syncJob.update({ where: { id: job.id }, data: { leaseUntil: new Date(0) } });
    expect(await service.run(ownerId, job.id)).toMatchObject({ status: "COMPLETED", stored: 1 });
  } finally { release(); }
  await expect(old).rejects.toMatchObject({ code: "LEASE_LOST" });
  expect(await db.matchParticipant.count({ where: { ownerId } })).toBe(10);
});

it("stops on expired credentials, supports explicit retry and bounds repeated timeouts", async () => {
  const { ownerId, one } = await workspace();
  const source = fixtureSource(), service = new SyncService(db, source);
  vi.spyOn(source, "account").mockRejectedValueOnce(new SyncFault("RIOT_403"));
  const job = await service.create(ownerId, one.id, 1);
  expect(await service.run(ownerId, job.id)).toMatchObject({ status: "FAILED", attempts: 1, errorCode: "RIOT_403" });
  await expect(service.run(ownerId, job.id)).rejects.toMatchObject({ status: 409 });
  vi.spyOn(source, "rank").mockRejectedValue(new SyncFault("NETWORK_TIMEOUT", 2000));
  expect(await service.run(ownerId, job.id, true)).toMatchObject({ status: "PAUSED" });
  for (let n = 2; n <= 4; n++) {
    await db.syncJob.update({ where: { id: job.id }, data: { retryAt: new Date(0) } });
    expect(await service.run(ownerId, job.id)).toMatchObject({ attempts: n, status: n === 4 ? "FAILED" : "PAUSED" });
  }
});

it("shares host capacity and Retry-After across independent database gate instances", async () => {
  const host = "fixture-" + crypto.randomUUID();
  const first = databaseRateGate(db), second = databaseRateGate(db);
  try {
    await first.after(host, "match:ids", new Headers({ "X-App-Rate-Limit": "1:20", "X-App-Rate-Limit-Count": "0:20" }));
    const claims = await Promise.allSettled([first.before(host, "match:ids"), second.before(host, "match:detail")]);
    expect(claims.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(claims.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "RATE_WAIT" } });
    await first.after(host, "match:ids", new Headers({ "X-Rate-Limit-Type": "service" }), 30000);
    await expect(second.before(host, "match:timeline")).rejects.toMatchObject({ code: "RATE_WAIT", retryMs: expect.any(Number) });
  } finally { await db.riotRateState.deleteMany({ where: { host } }); }
});

it("distinguishes a missing match from an excluded remake and keeps the rest of the list", async () => {
  const { one, ownerId } = await workspace();
  const source = fixtureSource(), service = new SyncService(db, source);
  const remake = sampleMatch(fixtureIds[1]);
  remake.info.gameDuration = 180;
  vi.spyOn(source, "match").mockRejectedValueOnce(new SyncFault("RIOT_404")).mockResolvedValueOnce(remake);
  const job = await service.create(ownerId, one.id, 3);
  expect(await service.run(ownerId, job.id)).toMatchObject({ status: "PENDING", missingDetails: 1, skipped: 1 });
  expect(await service.run(ownerId, job.id)).toMatchObject({ status: "PARTIAL", processed: 3, stored: 1 });
});

it("imports at most twenty IDs and retires oversized legacy jobs without rewriting their checkpoint",async()=>{
 const {ownerId,one}=await workspace(),source=fixtureSource();
 const ids=Array.from({length:35},(_,i)=>"VN2_"+(81000+i));
 const fetchIds=vi.spyOn(source,"ids").mockResolvedValue(ids);
 const service=new SyncService(db,source),job=await service.create(ownerId,one.id,20);
 await expect(service.create(ownerId,one.id,21)).rejects.toMatchObject({code:"INVALID_COUNT"});
 let state=await service.run(ownerId,job.id);
 for(let i=0;i<12&&state.status==="PENDING";i++)state=await service.run(ownerId,job.id);
 expect(state).toMatchObject({status:"COMPLETED",total:20,processed:20,stored:20});
 expect(fetchIds).toHaveBeenCalledWith("VN2","fixture-puuid-0",20,420);
 expect(await db.match.count({where:{ownerId}})).toBe(20);
 const saved=await db.syncJob.findUniqueOrThrow({where:{id:job.id}});
 const legacy=await db.syncJob.create({data:{ownerId,playerId:one.id,requestedCount:50,checkpoint:saved.checkpoint!,status:"RUNNING",leaseToken:crypto.randomUUID(),leaseUntil:new Date()}});
 expect(await service.run(ownerId,legacy.id)).toMatchObject({status:"FAILED",errorCode:"WINDOW_CHANGED"});
 const stopped=await db.syncJob.findUniqueOrThrow({where:{id:legacy.id}});
 expect(stopped.checkpoint).toEqual(legacy.checkpoint);
 expect(stopped.leaseToken).toBeNull();
 expect(fetchIds).toHaveBeenCalledTimes(1);
 const old=await db.syncJob.create({data:{ownerId,playerId:one.id,requestedCount:50,checkpoint:saved.checkpoint!,status:"PAUSED"}});
 const next=await service.create(ownerId,one.id,20);
 expect(next).toMatchObject({requestedCount:20,status:"PENDING"});
 expect(next.id).not.toBe(old.id);
 expect((await db.syncJob.findUniqueOrThrow({where:{id:old.id}})).errorCode).toBe("WINDOW_CHANGED");
 expect(await db.match.count({where:{ownerId}})).toBe(20);
},20000);

it("reads the latest job for the selected queue, including legacy Solo checkpoints, without crossing owners", async () => {
  const {ownerId, one, two} = await workspace(), foreign = await workspace();
  const service = new SyncService(db, fixtureSource());
  expect(await service.latest(ownerId, one.id, 420)).toBeNull();
  expect(await service.latest(ownerId, one.id, 440)).toBeNull();
  const flexOnly = await service.create(ownerId, two.id, 20, 440);
  expect(await service.latest(ownerId, two.id, 420)).toBeNull();
  expect(await service.latest(ownerId, two.id, 440)).toMatchObject({id:flexOnly.id,queueId:440});
  const solo = await service.create(ownerId, one.id, 20, 420);
  const row = await db.syncJob.findUniqueOrThrow({where:{id:solo.id}});
  const legacy = {...row.checkpoint as Record<string,unknown>};
  delete legacy.queueId;
  await db.syncJob.update({where:{id:solo.id},data:{status:"COMPLETED",checkpoint:legacy as typeof row.checkpoint & object}});
  expect(await service.latest(ownerId, one.id, 440)).toBeNull();
  const flex = await service.create(ownerId, one.id, 20, 440);
  await db.syncJob.update({where:{id:flex.id},data:{status:"FAILED",errorCode:"RIOT_403"}});
  expect(await service.latest(ownerId, one.id, 420)).toMatchObject({id:solo.id,queueId:420,status:"COMPLETED"});
  expect(await service.latest(ownerId, one.id, 440)).toMatchObject({id:flex.id,queueId:440,status:"FAILED"});
  const newerSolo = await service.create(ownerId, one.id, 20, 420);
  expect(await service.latest(ownerId, one.id, 420)).toMatchObject({id:newerSolo.id,queueId:420});
  expect(await service.latest(ownerId, one.id, 440)).toMatchObject({id:flex.id,queueId:440});
  expect(await service.latest(foreign.ownerId, one.id, 420)).toBeNull();
  expect(await service.latest(ownerId, foreign.one.id, 440)).toBeNull();
});


it("paces repeated429 without spending failure budget and honors a longer server deadline",async()=>{
 const {ownerId,one}=await workspace(),source=fixtureSource();
 vi.spyOn(source,"account").mockRejectedValue(new SyncFault("RIOT_429",30000));
 const service=new SyncService(db,source),job=await service.create(ownerId,one.id,3);
 for(let n=0;n<5;n++){
  const before=Date.now(),paused=await service.run(ownerId,job.id);
  expect(paused).toMatchObject({id:job.id,status:"PAUSED",attempts:0,processed:0});
  expect(Date.parse(paused.retryAt!)).toBeGreaterThanOrEqual(before+30000);
  await db.syncJob.update({where:{id:job.id},data:{retryAt:new Date(0)}});
 }
});
it("retries known temporary5xx without a delay hint, waits10s and leaves credentials terminal",async()=>{
 const {ownerId,one}=await workspace(),source=fixtureSource(),service=new SyncService(db,source);
 vi.spyOn(source,"account").mockRejectedValueOnce(new SyncFault("RIOT_503"));
 const job=await service.create(ownerId,one.id,1),before=Date.now();
 const paused=await service.run(ownerId,job.id);
 expect(paused).toMatchObject({status:"PAUSED",attempts:1});
 expect(Date.parse(paused.retryAt!)).toBeGreaterThanOrEqual(before+10000);
 await db.syncJob.update({where:{id:job.id},data:{retryAt:new Date(0)}});
 expect(await service.run(ownerId,job.id)).toMatchObject({status:"COMPLETED",stored:1});
});
