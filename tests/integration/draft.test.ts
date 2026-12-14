import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { LineupService } from "@/modules/lineups/service";
import { DraftService } from "@/modules/drafts/service";
import { TacticalService } from "@/modules/tactics/service";
import { standardTurns } from "@/engines/draft/standard";
import { roles } from "@/config/player-analytics";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { draftDemoChampions } from "../../prisma/fixtures/champions";
import { testDatabaseUrl } from "../database";
import { removeLineupFixtures } from "../fixtures/lineup-db";
vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const drafts = new DraftService(db),
  tactics = new TacticalService(db),
  lineups = new LineupService(db);
const owners: string[] = [];
let owner: string, other: string, teamId: string, prepId: string, otherPrep: string;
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
  teamId = (await db.team.create({ data: { ownerId: owner, kind: "HOME", region: "VN", name: "Đội DEMO" } }))
    .id;
  await seedLineupDemo(db, owner, teamId);
  prepId = (await lineups.create(owner, await fixtureTournament(db, owner, teamId))).id;
  otherPrep = (await lineups.create(owner, await fixtureTournament(db, owner, teamId))).id;
  await lineups.generate(owner, prepId, { source: "DEMO", expectedRevision: 0, locks: {}, patch: null });
  await lineups.confirm(owner, (await lineups.read(owner, prepId)).options[0].id, 1);
}, 30000);
afterAll(async () => {
  try {
    await removeLineupFixtures(db, owners);
  } finally {
    await db.$disconnect();
  }
});
it("scopes nested reads and writes, requires a lineup and serializes concurrent turns", async () => {
  await expect(drafts.create(owner, otherPrep, "BLUE")).rejects.toMatchObject({ status: 409 });
  await expect(drafts.create(other, prepId, "BLUE")).rejects.toMatchObject({ status: 404 });
  const d = await drafts.create(owner, prepId, "BLUE");
  const move = {
    expectedRevision: 0,
    command: { type: "PLAY" as const, action: { ...standardTurns[0], championId: draftDemoChampions[0][0] } },
  };
  await expect(drafts.read(other, d.id)).rejects.toMatchObject({ status: 404 });
  await expect(drafts.change(other, d.id, move)).rejects.toMatchObject({ status: 404 });
  await expect(drafts.workspace(owner, otherPrep, d.id)).rejects.toMatchObject({ status: 404 });
  await expect(
    drafts.change(owner, d.id, {
      ...move,
      command: { ...move.command, action: { ...move.command.action, championId: 2147483647 } },
    }),
  ).rejects.toMatchObject({ code: "ILLEGAL_DRAFT" });
  const races = await Promise.allSettled([
    drafts.change(owner, d.id, move),
    drafts.change(owner, d.id, move),
  ]);
  expect(races.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(races.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "STALE_DRAFT" } });
  expect((await drafts.read(owner, d.id)).actions).toHaveLength(1);
});
it("persists true pick order, atomically refreshes tactics with unknown enemy roles, and clones confirmed plans independently", async () => {
  const prior = await tactics.generate(owner, prepId, 0);
  let draft = await drafts.create(owner, prepId, "RED");
  for (const [i, turn] of standardTurns.entries())
    draft = await drafts.change(owner, draft.id, {
      expectedRevision: draft.revision,
      command: { type: "PLAY", action: { ...turn, championId: draftDemoChampions[i][0] } },
    });
  const red = draft.actions
    .filter((a) => a.side === "RED" && a.kind === "PICK")
    .map((a) => a.championId)
    .reverse();
  for (const [i, role] of roles.entries())
    draft = await drafts.change(owner, draft.id, {
      expectedRevision: draft.revision,
      command: { type: "ASSIGN", side: "RED", role, championId: red[i] },
    });
  const confirm = { expectedRevision: draft.revision, command: { type: "CONFIRM" as const } };
  const results = await Promise.allSettled([
    drafts.change(owner, draft.id, confirm),
    drafts.change(owner, draft.id, confirm),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  draft = await drafts.read(owner, draft.id);
  expect(draft.tacticalRevision).toBe(prior.revision + 1);
  const snapshot = (await tactics.read(owner, prepId, draft.tacticalRevision!)).plan!;
  expect(snapshot.generated.home.composition).toMatchObject({
    stage: "CONFIRMED",
    draft: {
      draftId: draft.id,
      revision: draft.revision,
      own: draft.assignments.RED,
      opponent: {},
      opponentPicks: draft.actions
        .filter((a) => a.side === "BLUE" && a.kind === "PICK")
        .map((a) => a.championId),
    },
  });
  expect((await tactics.read(owner, prepId, prior.revision)).plan).toEqual(prior);
  await expect(
    drafts.change(owner, draft.id, { expectedRevision: draft.revision, command: { type: "UNDO" } }),
  ).rejects.toMatchObject({ code: "DRAFT_CONFIRMED" });
  await expect(
    db.draftAction.delete({ where: { draftId_sequence: { draftId: draft.id, sequence: 20 } } }),
  ).rejects.toThrow();
  const edits = { strategy: "Giữ tầm nhìn ở sông.", roles: { TOP: "Đón đợt lính đầu." } };
  const edited = await tactics.change(owner, prepId, {
    expectedRevision: snapshot.revision,
    action: "EDIT",
    edits,
  });
  const saved = await tactics.change(owner, prepId, {
    expectedRevision: edited.revision,
    action: "FINALIZE",
  });
  expect(saved.generated.finalSheet).toMatchObject({
    draftId: draft.id,
    ownSide: "RED",
    assignments: draft.assignments,
    turns: draft.actions,
    team: "Đội DEMO",
    series: null,
  });
  expect(saved.generated.analysis?.own.assigned).toEqual(roles);
  expect(saved.edits).toEqual(edits);
  await expect(tactics.read(other, prepId, saved.revision)).rejects.toMatchObject({ status: 404 });
  await tactics.generate(owner, prepId, saved.revision);
  expect((await tactics.read(owner, prepId)).latestFinalRevision).toBe(saved.revision);
  await db.team.update({ where: { id: teamId }, data: { name: "Đội đổi tên" } });
  expect((await tactics.read(owner, prepId, saved.revision)).plan).toEqual(saved);
  const clone = await drafts.change(owner, draft.id, {
    expectedRevision: draft.revision,
    command: { type: "CLONE" },
  });
  expect(clone).toMatchObject({
    revision: 0,
    tacticalRevision: null,
    catalog: draft.catalog,
    actions: draft.actions,
    assignments: draft.assignments,
  });
  await drafts.change(owner, clone.id, { expectedRevision: 0, command: { type: "RESET" } });
  expect((await drafts.read(owner, clone.id)).actions).toHaveLength(0);
  expect(await drafts.read(owner, draft.id)).toEqual(draft);
}, 15000);
