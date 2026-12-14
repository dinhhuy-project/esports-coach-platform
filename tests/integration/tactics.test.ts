import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { TacticalService } from "@/modules/tactics/service";
import { ScoutingService } from "@/modules/scouting/service";
import { LineupService } from "@/modules/lineups/service";
import { AnalyticsService } from "@/modules/analytics/service";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { seedScoutingDemo } from "../../prisma/scouting-demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { testDatabaseUrl } from "../database";
vi.mock("server-only", () => ({}));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const tactics = new TacticalService(db),
  lineups = new LineupService(db),
  scout = new ScoutingService(db);
const owners: string[] = [];
let owner: string, other: string, teamId: string, opponentId: string;
const filters = { source: "DEMO" as const, patch: null, limit:20 };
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
  teamId = (await db.team.create({ data: { ownerId: owner, kind: "HOME", region: "VN", name: "Đội nhà" } }))
    .id;
  const ids = await seedLineupDemo(db, owner, teamId);
  await new AnalyticsService(db).refresh(owner, ids[0], filters);
  opponentId = (await seedScoutingDemo(db, owner)).opponentId;
}, 30000);
afterAll(async () => {
  try {
    await removeLineupFixtures(db, owners);
  } finally {
    await db.$disconnect();
  }
});
it("requires the confirmed lineup, scopes reads and mutations and references only the selected option", async () => {
  const prep = await lineups.create(owner, await fixtureTournament(db, owner, teamId, opponentId));
  expect((await tactics.read(owner, prep.id)).plan).toBeNull();
  await expect(tactics.generate(owner, prep.id, 0)).rejects.toMatchObject({ code: "LINEUP_REQUIRED" });
  await expect(tactics.read(other, prep.id)).rejects.toMatchObject({ status: 404 });
  await expect(tactics.generate(other, prep.id, 0)).rejects.toMatchObject({ status: 404 });
  await expect(
    tactics.change(other, prep.id, { action: "FINALIZE", expectedRevision: 0 }),
  ).rejects.toMatchObject({ status: 404 });
  await lineups.generate(owner, prep.id, { ...filters, expectedRevision: 0, locks: {} });
  const options = (await lineups.read(owner, prep.id)).options;
  await lineups.confirm(owner, options[0].id, 1);
  const a = await tactics.generate(owner, prep.id, 0);
  expect(a.generated.scoutingUse).toBe("MISSING");
  const row = {
    preparationId: prep.id,
    ownerId: owner,
    revision: 2,
    optionId: options[0].id,
    generated: a.generated,
    edits: a.edits,
  };
  await expect(
    db.tacticalRevision.create({ data: { ...row, optionId: options[1].id } }),
  ).rejects.toMatchObject({ code: "P2003" });
  await expect(db.tacticalRevision.create({ data: { ...row, ownerId: other } })).rejects.toMatchObject({
    code: "P2003",
  });
  await expect(db.tacticalRevision.create({ data: { ...row, revision: 1 } })).rejects.toMatchObject({
    code: "P2002",
  });
  await expect(tactics.read(owner, prep.id, 2)).rejects.toMatchObject({ status: 404 });
});
it("serializes edits and finalization, reads exact history and refreshes draft context without mutating the reviewed version", async () => {
  const prep = await lineups.create(owner, await fixtureTournament(db, owner, teamId, opponentId));
  await lineups.generate(owner, prep.id, { ...filters, expectedRevision: 0, locks: {} });
  const opt = (await lineups.read(owner, prep.id)).options[0];
  await lineups.confirm(owner, opt.id, 1);
  const early = await tactics.generate(owner, prep.id, 0);
  const report = await scout.generate(owner, opponentId, filters);
  await scout.attach(owner, prep.id, report.id);
  const generated = await tactics.generate(owner, prep.id, 1);
  expect(generated.generated).toMatchObject({
    optionId: opt.id,
    scoutingId: report.id,
    scoutingUse: "COMPARABLE",
    opponent: { team: { results: { total: 2 } } },
  });
  const edits = { roles: { TOP: "Bảo vệ lối về." }, strategy: "Ưu tiên kiểm soát thông tin." };
  const save = () => tactics.change(owner, prep.id, { action: "EDIT", expectedRevision: 2, edits });
  const race = await Promise.allSettled([save(), save()]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(race.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const final = await tactics.change(owner, prep.id, { action: "FINALIZE", expectedRevision: 3 });
  expect(final).toMatchObject({ finalized: true, revision: 4, edits, generated: generated.generated });
  await expect(
    tactics.change(owner, prep.id, { action: "EDIT", expectedRevision: 4, edits }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    db.tacticalRevision.update({
      where: { preparationId_revision: { preparationId: prep.id, revision: 4 } },
      data: { edits: { roles: {} } },
    }),
  ).rejects.toThrow();
  const draft = {
    status: "CONFIRMED" as const,
    draftId: crypto.randomUUID(),
    preparationId: prep.id,
    optionId: opt.id,
    revision: 1,
    own: { TOP: 1, JUNGLE: 2, MID: 3, ADC: 4, SUPPORT: 5 },
    opponent: { TOP: 6, JUNGLE: 7, MID: 8, ADC: 9, SUPPORT: 10 },
  };
  await expect(
    tactics.generate(owner, prep.id, 4, { ...draft, optionId: crypto.randomUUID() }),
  ).rejects.toThrow();
  const next = await tactics.generate(owner, prep.id, 4, draft);
  expect(next).toMatchObject({
    revision: 5,
    finalized: false,
    edits: { roles: {} },
    generated: { home: { composition: { stage: "CONFIRMED", draft } } },
  });
  const refreshed = await tactics.generate(owner, prep.id, 5);
  expect(refreshed.generated.home.composition).toEqual(next.generated.home.composition);
  expect((await tactics.read(owner, prep.id, 1)).plan).toEqual(early);
  expect((await tactics.read(owner, prep.id, 4)).plan).toEqual(final);
  await expect(tactics.read(other, prep.id, 4)).rejects.toMatchObject({ status: 404 });
});
