import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { LineupService } from "@/modules/lineups/service";
import { TacticalService } from "@/modules/tactics/service";
import { DraftService } from "@/modules/drafts/service";
import { SeriesService, type SeriesView } from "@/modules/series/service";
import { standardTurns, picked } from "@/engines/draft/standard";
import { roles } from "@/config/player-analytics";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { testDatabaseUrl } from "../database";
import { removeLineupFixtures } from "../fixtures/lineup-db";
vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const series = new SeriesService(db),
  drafts = new DraftService(db),
  lineups = new LineupService(db),
  tactics = new TacticalService(db);
const owners: string[] = [];
let owner: string, other: string, prep: string, another: string, fixtureTeamId: string;
beforeAll(async () => {
  for (let i = 0; i < 2; i++)
    owners.push(
      (
        await db.user.create({
          data: { email: crypto.randomUUID() + "@example.test", passwordHash: "disabled", isDemo: true },
        })
      ).id,
    );
  [owner, other] = owners;
  const team = await db.team.create({
    data: { ownerId: owner, kind: "HOME", region: "VN", name: "Series DEMO" },
  });
  fixtureTeamId=team.id;
  await seedLineupDemo(db, owner, team.id);
  for (let i = 0; i < 2; i++) {
    const p = await lineups.create(owner, await fixtureTournament(db, owner, team.id, null, {draftMode:"FEARLESS",bestOf:i?1:5}));
    await lineups.generate(owner, p.id, { source: "DEMO", expectedRevision: 0, locks: {}, patch: null });
    await lineups.confirm(owner, (await lineups.read(owner, p.id)).options[0].id, 1);
    if (!i) prep = p.id;
    else another = p.id;
  }
}, 30000);
afterAll(async () => {
  try {
    await removeLineupFixtures(db, owners);
  } finally {
    await db.$disconnect();
  }
});
const context = (s: SeriesView, gameNumber: number) => ({
  id: s.id,
  gameNumber,
  expectedRevision: s.revision,
});
function input(s: SeriesView, offset: number, correct = false) {
  return {
    confirmedActual: true as const,
    expectedRevision: s.revision,
    operation: correct ? ("CORRECT" as const) : ("REGISTER" as const),
    picks: {
      ownSide: "RED" as const,
      blue: s.catalog.slice(offset, offset + 5).map((c) => c.id),
      red: s.catalog.slice(offset + 5, offset + 10).map((c) => c.id),
    },
  };
}
it("scopes series and snapshots, serializes duplicate registrations and reaches 40 locks in game five", async () => {
  let s = await series.create(owner, prep, 5);
  expect(s.catalog).toHaveLength(60);
  await expect(series.read(other, s.id)).rejects.toMatchObject({ status: 404 });
  await expect(series.record(other, s.id, 1, input(s, 0))).rejects.toMatchObject({ status: 404 });
  await expect(drafts.create(owner, another, "BLUE", context(s, 1))).rejects.toMatchObject({ status: 404 });
  await expect(series.record(owner, s.id, 2, input(s, 0))).rejects.toMatchObject({ status: 409 });
  const one = await series.create(owner, another, 1);
  await expect(drafts.create(owner, another, "BLUE", context(one, 2))).rejects.toMatchObject({ status: 409 });
  const sim = await drafts.create(owner, prep, "RED", context(s, 5));
  expect(sim.series?.missingGames).toEqual([1, 2, 3, 4]);
  await expect(
    drafts.change(owner, sim.id, { expectedRevision: 0, command: { type: "CONFIRM" } }),
  ).rejects.toMatchObject({ code: "HISTORY_REQUIRED" });
  const writes = await Promise.allSettled([
    series.record(owner, s.id, 1, input(s, 0)),
    series.record(owner, s.id, 1, input(s, 0)),
  ]);
  expect(writes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(writes.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "STALE_SERIES" } });
  s = await series.read(owner, s.id);
  for (let g = 2; g <= 4; g++) s = await series.record(owner, s.id, g, input(s, (g - 1) * 10));
  const fifth = await drafts.create(owner, prep, "BLUE", context(s, 5));
  expect(fifth.series?.locks).toHaveLength(40);
  expect(fifth.series?.missingGames).toEqual([]);
  expect((await drafts.read(owner, sim.id)).series?.invalidated?.changedGame).toBe(1);
  await expect(
    drafts.change(owner, sim.id, { expectedRevision: 0, command: { type: "CLONE" } }),
  ).rejects.toMatchObject({ code: "INVALIDATED_DRAFT" });
  const copied = await drafts.change(owner, fifth.id, { expectedRevision: 0, command: { type: "CLONE" } });
  expect(copied.series).toEqual(fifth.series);
  await expect(
    db.seriesHistory.create({
      data: { seriesId: s.id, revision: 1, changedGame: 1, games: s.games.slice(0, 1) },
    }),
  ).rejects.toMatchObject({ code: "P2002" });
  await expect(db.draftPlan.update({ where: { id: fifth.id }, data: { gameNumber: 1 } })).rejects.toThrow();
  expect((await series.read(owner, one.id)).games).toEqual([]);
});
it("uses actuals from both sides for all turns, invalidates dependent confirmed drafts without overwriting them", async () => {
  const p = await lineups.create(owner, await fixtureTournament(db, owner, fixtureTeamId, null, {draftMode:"FEARLESS",bestOf:3}));
  prep=p.id; await lineups.generate(owner,prep,{source:"DEMO",patch:null,expectedRevision:0,locks:{}});
  await lineups.confirm(owner,(await lineups.read(owner,prep)).options[0].id,1);
  let s = await series.create(owner, prep, 3);
  const initial = await drafts.create(owner, prep, "BLUE", context(s, 1));
  s = await series.record(owner, s.id, 1, input(s, 0));
  let d = await drafts.create(owner, prep, "RED", context(s, 2));
  expect(d.series?.locks).toHaveLength(10);
  for (const [i, turn] of standardTurns.entries()) {
    const blocked = s.catalog[i % 10].id;
    await expect(
      drafts.change(owner, d.id, {
        expectedRevision: d.revision,
        command: { type: "PLAY", action: { ...turn, championId: blocked } },
      }),
    ).rejects.toMatchObject({ code: "FEARLESS_LOCK" });
    d = await drafts.change(owner, d.id, {
      expectedRevision: d.revision,
      command: { type: "PLAY", action: { ...turn, championId: s.catalog[10 + i].id } },
    });
  }
  const red = picked(d.actions, "RED");
  for (const [i, role] of roles.entries())
    d = await drafts.change(owner, d.id, {
      expectedRevision: d.revision,
      command: { type: "ASSIGN", side: "RED", role, championId: red[i] },
    });
  d = await drafts.change(owner, d.id, { expectedRevision: d.revision, command: { type: "CONFIRM" } });
  expect((await series.read(owner, s.id)).revision).toBe(1);
  const sim3 = await drafts.create(owner, prep, "BLUE", context(s, 3));
  expect(sim3.series?.locks).toHaveLength(10);
  expect(sim3.series?.missingGames).toEqual([2]);
  s = await series.record(owner, s.id, 2, input(s, 20));
  const oldRevision = s.revision;
  const history = s.games;
  const originalPlan = (await tactics.read(owner, prep, d.tacticalRevision!)).plan;
  await expect(series.record(owner, s.id, 1, input(s, 30))).rejects.toMatchObject({ status: 409 });
  s = await series.record(owner, s.id, 1, input(s, 30, true));
  expect(s.games).toHaveLength(1);
  const old = await drafts.read(owner, d.id);
  expect(old.series?.invalidated).toEqual({ revision: s.revision, changedGame: 1 });
  await expect(
    drafts.change(owner, d.id, { expectedRevision: d.revision, command: { type: "RESET" } }),
  ).rejects.toMatchObject({ code: "INVALIDATED_DRAFT" });
  expect(old.actions).toEqual(d.actions);
  expect(old.series?.locks).toEqual(d.series?.locks);
  expect((await drafts.read(owner, initial.id)).series?.invalidated).toBeNull();
  expect((await series.read(owner, s.id, oldRevision)).games).toEqual(history);
  const historical = await tactics.read(owner, prep, d.tacticalRevision!);
  expect(historical.plan).toEqual(originalPlan);
  expect(historical.invalidated?.changedGame).toBe(1);
  await expect(
    tactics.change(owner, prep, { expectedRevision: d.tacticalRevision!, action: "FINALIZE" }),
  ).rejects.toMatchObject({ code: "INVALIDATED_DRAFT" });
  expect((await tactics.generate(owner, prep, d.tacticalRevision!)).generated.home.composition.stage).toBe(
    "POTENTIAL",
  );
  expect((await drafts.create(owner, prep, "RED", context(s, 3))).series?.missingGames).toEqual([2]);
}, 20000);

it("preserves the final Fearless sheet and its original lock reasons after a correction", async () => {
  const p = await lineups.create(owner, await fixtureTournament(db, owner, fixtureTeamId, null, {draftMode:"FEARLESS",bestOf:3}));
  another=p.id; await lineups.generate(owner,another,{source:"DEMO",patch:null,expectedRevision:0,locks:{}});
  await lineups.confirm(owner,(await lineups.read(owner,another)).options[0].id,1);
  let s = await series.create(owner, another, 3);
  s = await series.record(owner, s.id, 1, input(s, 0));
  let d = await drafts.create(owner, another, "BLUE", context(s, 2));
  for (const [i, turn] of standardTurns.entries())
    d = await drafts.change(owner, d.id, {
      expectedRevision: d.revision,
      command: { type: "PLAY", action: { ...turn, championId: s.catalog[i + 10].id } },
    });
  const ids = picked(d.actions, "BLUE");
  for (const [i, role] of roles.entries())
    d = await drafts.change(owner, d.id, {
      expectedRevision: d.revision,
      command: { type: "ASSIGN", side: "BLUE", role, championId: ids[i] },
    });
  d = await drafts.change(owner, d.id, { expectedRevision: d.revision, command: { type: "CONFIRM" } });
  // Shape stored by M09, before composition analysis existed.
  const original = (await tactics.read(owner, another, d.tacticalRevision!)).plan!;
  const legacy = { ...original.generated, version: "tactics-1.0.0" };
  delete legacy.analysis;
  await db.tacticalRevision.create({
    data: {
      ownerId: owner,
      preparationId: another,
      optionId: d.optionId,
      generated: legacy,
      edits: { roles: {} },
      revision: original.revision + 1,
    },
  });
  const save = () =>
    tactics.change(owner, another, { expectedRevision: original.revision + 1, action: "FINALIZE" });
  const writes = await Promise.allSettled([save(), save()]);
  expect(writes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(writes.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "STALE_TACTICS" } });
  const saved = (await tactics.read(owner, another)).plan!;
  expect(saved.generated.analysis?.own.picked).toBe(5);
  expect(saved.generated.finalSheet?.series).toMatchObject({
    game: 2,
    historyRevision: 1,
    locks: d.series?.locks,
  });
  await series.record(owner, s.id, 1, input(s, 30, true));
  expect(await tactics.read(owner, another, saved.revision)).toMatchObject({
    plan: saved,
    invalidated: { changedGame: 1 },
  });
  expect((await tactics.read(owner, another, original.revision + 1)).plan?.generated).toEqual(legacy);
}, 20000);
