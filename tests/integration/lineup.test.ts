import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { LineupService } from "@/modules/lineups/service";
import { AnalyticsService } from "@/modules/analytics/service";
import { pairKey } from "@/engines/lineup/synergy";
import { roles } from "@/config/player-analytics";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const svc = new LineupService(db),
  filter = { source: "DEMO" as const, patch: null },
  args = { ...filter, expectedRevision: 0, locks: {} };
const owners: string[] = [];
async function workspace() {
  const user = await db.user.create({
    data: { email: crypto.randomUUID() + "@example.test", isDemo: true, passwordHash: "disabled" },
  });
  owners.push(user.id);
  const team = await db.team.create({ data: { ownerId: user.id, name: "Đội mẫu", kind: "HOME", region: "VN" } });
  return { ownerId: user.id, teamId: team.id };
}
let home: Awaited<ReturnType<typeof workspace>>, other: typeof home, ids: string[];
beforeAll(async () => {
  home = await workspace();
  other = await workspace();
  ids = await seedLineupDemo(db, home.ownerId, home.teamId);
  for (const id of ids) await new AnalyticsService(db).refresh(home.ownerId, id, { ...filter, limit: 50 });
}, 30000);
afterAll(async () => {
  try {
    await removeLineupFixtures(db, owners);
  } finally {
    await db.$disconnect();
  }
});

it("uses observed roles, source, patch and ownership; enforces canonical pair and unique members in PostgreSQL", async () => {
  const { ownerId, teamId } = home;
  expect(await seedLineupDemo(db, ownerId, teamId)).toEqual(ids);
  const ctx = await svc.matrix(ownerId, teamId, filter);
  const shared = ctx.pairs[pairKey(ids[0], "TOP", ids[1], "JUNGLE")];
  expect(shared).toMatchObject({
    games: 6,
    label: "BLENDED",
    results: 6,
    kills: { total: 180 },
    objectives: { joint: 180, total: 180 },
  });
  expect(ctx.pairs[pairKey(ids[0], "TOP", ids[5], "MID")].games).toBe(0);
  expect(
    (await svc.matrix(ownerId, teamId, { ...filter, source: "RIOT" })).pairs[
      pairKey(ids[0], "TOP", ids[1], "JUNGLE")
    ].label,
  ).toBe("PRIOR_ONLY");
  expect(
    (await svc.matrix(ownerId, teamId, { ...filter, patch: "99.99" })).pairs[
      pairKey(ids[0], "TOP", ids[1], "JUNGLE")
    ].games,
  ).toBe(0);
  await expect(svc.matrix(other.ownerId, teamId, filter)).rejects.toMatchObject({ status: 404 });
  await expect(svc.create(ownerId, { teamId, opponentId: other.teamId })).rejects.toMatchObject({ status: 404 });
  const { id } = await svc.create(ownerId, { teamId, opponentId: null });
  await expect(svc.generate(other.ownerId, id, args)).rejects.toMatchObject({ status: 404 });
  await expect(svc.generate(ownerId, id, { ...args, locks: { TOP: crypto.randomUUID() } })).rejects.toMatchObject({
    status: 404,
  });
  const race = await Promise.allSettled([svc.generate(ownerId, id, args), svc.generate(ownerId, id, args)]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(race.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const record = await db.playerSynergy.findFirstOrThrow({ where: { ownerId } });
  await expect(db.playerSynergy.create({ data: { ...record, evidence: {} } })).rejects.toMatchObject({
    code: "P2002",
  });
  await expect(
    db.playerSynergy.create({
      data: { ...record, playerA: record.playerB, playerB: record.playerA, evidence: {} },
    }),
  ).rejects.toThrow();
  await expect(
    db.playerSynergy.updateMany({ where: { ownerId }, data: { ownerId: other.ownerId } }),
  ).rejects.toMatchObject({ code: "P2003" });
  const p = await svc.read(ownerId, id),
    option = p.options[0];
  expect(p.options).toHaveLength(6);
  expect(p.options.some((o) => o.ratings.DEFAULT.score !== null)).toBe(true);
  await expect(
    db.lineupMember.create({ data: { optionId: option.id, ownerId, playerId: option.bench, role: null } }),
  ).rejects.toMatchObject({ code: "P2002" });
  await expect(svc.read(other.ownerId, id)).rejects.toMatchObject({ status: 404 });
}, 15000);
it("serializes competing confirmations, replays the winner and preserves evidence after input changes", async () => {
  const { ownerId, teamId } = home,
    prep = await svc.create(ownerId, { teamId, opponentId: null });
  await svc.generate(ownerId, prep.id, args);
  const before = await svc.read(ownerId, prep.id);
  const [a, b] = before.options;
  await expect(svc.confirm(other.ownerId, a.id, 1)).rejects.toMatchObject({ status: 404 });
  const race = await Promise.allSettled([svc.confirm(ownerId, a.id, 1), svc.confirm(ownerId, b.id, 1)]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(race.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const locked = (await svc.read(ownerId, prep.id)).confirmation!;
  expect(locked.pairs).toHaveLength(10);
  expect(locked.members).toHaveLength(6);
  expect(await svc.confirm(ownerId, locked.optionId, 1)).toEqual(locked);
  await expect(svc.generate(ownerId, prep.id, { ...args, expectedRevision: 2 })).rejects.toMatchObject({
    status: 409,
  });
  await expect(
    db.matchupPreparation.update({ where: { id: prep.id }, data: { confirmation: { tampered: true } } }),
  ).rejects.toThrow();
  await db.player.update({ where: { id: ids[0] }, data: { displayName: "Đã đổi tên" } });
  await new AnalyticsService(db).refresh(ownerId, ids[0], { ...filter, limit: 30 });
  expect((await svc.read(ownerId, prep.id)).confirmation).toEqual(locked);
}, 12000);
it("rejects a changed membership epoch, supports infeasible locks and persists all 720 fully-flex alternatives", async () => {
  const { ownerId, teamId } = home,
    p = await svc.create(ownerId, { teamId, opponentId: null });
  await svc.generate(ownerId, p.id, args);
  const prior = (await svc.read(ownerId, p.id)).options[0];
  const old = await db.teamRoster.findFirstOrThrow({ where: { playerId: ids[0], activeTo: null } });
  const at = new Date();
  await db.$transaction([
    db.teamRoster.update({ where: { id: old.id }, data: { activeTo: at } }),
    db.teamRoster.create({
      data: {
        teamId,
        ownerId,
        playerId: old.playerId,
        teamKind: "HOME",
        primaryRole: old.primaryRole,
        eligibleRoles: old.eligibleRoles,
        homeSlot: old.homeSlot,
        activeFrom: at,
      },
    }),
  ]);
  await expect(svc.confirm(ownerId, prior.id, 1)).rejects.toMatchObject({ code: "ROSTER_CHANGED" });
  expect(
    await svc.generate(ownerId, p.id, { ...args, expectedRevision: 1, locks: { TOP: ids[0], MID: ids[0] } }),
  ).toMatchObject({ count: 0, reason: expect.any(String) });
  await db.teamRoster.updateMany({
    where: { ownerId, teamId, activeTo: null },
    data: { eligibleRoles: [...roles] },
  });
  expect(await svc.generate(ownerId, p.id, { ...args, expectedRevision: 2 })).toMatchObject({ count: 720 });
  expect(await db.lineupMember.count({ where: { option: { preparationId: p.id } } })).toBe(4320);
  const active = await db.teamRoster.findFirstOrThrow({ where: { ownerId, teamId, activeTo: null } });
  await db.teamRoster.update({ where: { id: active.id }, data: { activeTo: new Date() } });
  await expect(svc.generate(ownerId, p.id, { ...args, expectedRevision: 3 })).rejects.toMatchObject({
    code: "HOME_ROSTER_SIZE",
  });
}, 30000);
