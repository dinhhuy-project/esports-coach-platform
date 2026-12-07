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
  expect(paused).toMatchObject({ status: "PAUSED", processed: 1, stored: 1, errorCode: "RIOT_429" });
  expect(Date.parse(paused.retryAt!)).toBeGreaterThanOrEqual(before + 7000);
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
