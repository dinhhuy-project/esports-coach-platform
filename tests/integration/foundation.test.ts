import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { testDatabaseUrl } from "../database";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const email = () => `m01-${randomUUID()}@example.test`;
const address = email();
const password = randomUUID();
let owner: Awaited<ReturnType<typeof seedDemo>>;
let other: typeof owner;

beforeAll(async () => {
  owner = await seedDemo(db, address, password);
  other = await seedDemo(db, email(), randomUUID());
});
afterAll(async () => {
  const ownerIds = [owner, other].filter(Boolean).map((item) => item.coachId);
  const where = { ownerId: { in: ownerIds } };
  try {
    await db.$transaction([
      db.teamRoster.deleteMany({ where }), db.syncJob.deleteMany({ where }),
      db.matchParticipant.deleteMany({ where }), db.match.deleteMany({ where }),
      db.player.deleteMany({ where }), db.team.deleteMany({ where }),
      db.user.deleteMany({ where: { id: { in: ownerIds } } }),
    ]);
  } finally {
    await db.$disconnect();
  }
});

function player(ownerId: string, puuid?: string) {
  return db.player.create({ data: { ownerId, puuid, displayName: "DEMO", gameName: "DEMO", tagLine: randomUUID(), platform: "VN2" } });
}

function membership(playerId: string, slot: number) {
  return {
    teamId: owner.teamId, ownerId: owner.coachId, teamKind: "HOME" as const,
    playerId, homeSlot: slot, primaryRole: "TOP" as const, eligibleRoles: ["TOP" as const],
  };
}

it("repeated concurrent seeds preserve the coach, password hash and customized home name", async () => {
  const hash = (await db.user.findUniqueOrThrow({ where: { id: owner.coachId } })).passwordHash;
  await db.team.update({ where: { id: owner.teamId }, data: { name: "Tên đã sửa" } });
  const runs = await Promise.all([seedDemo(db, address, password), seedDemo(db, address, password)]);
  expect(runs).toEqual([owner, owner]);
  expect((await db.user.findUniqueOrThrow({ where: { id: owner.coachId } })).passwordHash === hash).toBe(true);
  expect((await db.team.findUniqueOrThrow({ where: { id: owner.teamId } })).name).toBe("Tên đã sửa");
  await expect(seedDemo(db, address, randomUUID())).rejects.toThrow("xung đột");
  await expect(seedDemo(db, email())).rejects.toThrow("mật khẩu");
});

it("refuses to seed over a real coach even with matching credentials", async () => {
  await db.user.update({ where: { id: owner.coachId }, data: { isDemo: false } });
  try {
    await expect(seedDemo(db, address, password)).rejects.toThrow("xung đột");
  } finally {
    await db.user.update({ where: { id: owner.coachId }, data: { isDemo: true } });
  }
});

it("enforces one home per owner and deduplicates known PUUIDs within each workspace", async () => {
  await expect(db.team.create({ data: { ownerId: owner.coachId, kind: "HOME", name: "DEMO", region: "VN" } }))
    .rejects.toMatchObject({ code: "P2002" });
  const id = randomUUID();
  await player(owner.coachId, id);
  await expect(player(owner.coachId, id)).rejects.toMatchObject({ code: "P2002" });
  await player(other.coachId, id);
});

it("enforces owner consistency on roster, jobs and historical participants", async () => {
  const foreignPlayer = await player(other.coachId);
  await expect(db.teamRoster.create({ data: membership(foreignPlayer.id, 1) })).rejects.toMatchObject({ code: "P2003" });
  await expect(db.syncJob.create({ data: { ownerId: owner.coachId, playerId: foreignPlayer.id } }))
    .rejects.toMatchObject({ code: "P2003" });
  const data = { ownerId: owner.coachId, externalMatchId: randomUUID(), source: "DEMO" as const,
    patch: "fixture", durationSeconds: 1800, playedAt: new Date("2026-12-01T00:00:00Z") };
  const match = await db.match.create({ data });
  await expect(db.match.create({ data })).rejects.toMatchObject({ code: "P2002" });
  await db.match.create({ data: { ...data, ownerId: other.coachId } });

  // Roll the global catalog fixture back with its rejected participant.
  await expect(db.$transaction(async (tx) => {
    const champion = await tx.champion.create({ data: { id: -1, slug: "fixture", name: "Fixture", catalogVersion: "fixture" } });
    await tx.matchParticipant.create({ data: { ownerId: owner.coachId, matchId: match.id,
      participantSlot: 1, championId: champion.id, side: "BLUE", playerId: foreignPlayer.id } });
  })).rejects.toMatchObject({ code: "P2003" });
});

it("serializes duplicate roster slots, supports more than six members and preserves archived history", async () => {
  const players = await Promise.all(Array.from({ length: 7 }, () => player(owner.coachId)));
  await db.teamRoster.createMany({ data: players.slice(0, 5).map((p, i) => membership(p.id, i + 1)) });
  const contenders = players.slice(5);
  const writes = await Promise.allSettled(contenders.map((p) => db.teamRoster.create({ data: membership(p.id, 6) })));
  expect(writes.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  expect(writes.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "P2002" } });
  const active = { teamId: owner.teamId, activeTo: null };
  expect(await db.teamRoster.count({ where: active })).toBe(6);
  const winner = await db.teamRoster.findFirstOrThrow({ where: { ...active, homeSlot: 6 } });
  const remaining = contenders.find((p) => p.id !== winner.playerId)!;
  await db.teamRoster.create({ data: membership(remaining.id, 7) });
  expect(await db.teamRoster.count({ where: active })).toBe(7);
  await db.teamRoster.updateMany({where:{teamId:owner.teamId,playerId:remaining.id,activeTo:null},data:{activeTo:new Date()}});
  await db.teamRoster.update({ where: { id: winner.id }, data: { activeTo: new Date() } });
  await expect(db.teamRoster.create({ data: membership(players[0].id, 6) })).rejects.toMatchObject({ code: "P2002" });
  await db.teamRoster.create({ data: membership(remaining.id, 6) });
  expect(await db.teamRoster.count({ where: active })).toBe(6);
  expect(await db.teamRoster.count({ where: { teamId: owner.teamId } })).toBe(8);
});

it("accepts a variable opponent roster and requires distinct eligible roles including the primary role", async () => {
  const team = await db.team.create({ data: { ownerId: owner.coachId, kind: "OPPONENT", name: "Đối thủ DEMO", region: "VN" } });
  const players = await Promise.all(Array.from({ length: 7 }, () => player(owner.coachId)));
  const entries = players.map((p) => ({
    ownerId: owner.coachId, teamId: team.id, teamKind: team.kind, playerId: p.id,
    primaryRole: "MID" as const, eligibleRoles: ["MID", "TOP"] as ("MID" | "TOP")[],
  }));
  await expect(db.teamRoster.createMany({ data: entries })).resolves.toEqual({ count: 7 });
  const where = { teamId: team.id, playerId: players[0].id };
  await expect(db.teamRoster.updateMany({ where, data: { eligibleRoles: ["TOP"] } })).rejects.toThrow();
  await expect(db.teamRoster.updateMany({ where, data: { eligibleRoles: ["MID", "MID"] } })).rejects.toThrow();
  expect((await db.teamRoster.findFirstOrThrow({ where })).eligibleRoles).toEqual(["MID", "TOP"]);
});
