import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createPlayer, deletePlayer, updatePlayer } from "@/modules/players/service";
import { createTeam, deleteTeam } from "@/modules/teams/ownership";
import { addMember, changeMember, readRoster } from "@/modules/teams/roster";
import { seedDemo } from "../../prisma/demo";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => db }));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const credentials = () => seedDemo(db, randomUUID() + "@example.test", randomUUID());
let home: Awaited<ReturnType<typeof credentials>>;
let other: typeof home;
const profile = (gameName: string) => ({ displayName: gameName, gameName, tagLine: "VN", platform: "VN2" });
const top = { primaryRole: "TOP" as const, eligibleRoles: ["TOP" as const] };

beforeAll(async () => { home = await credentials(); other = await credentials(); });
afterAll(async () => {
  const owners = [home, other].filter(Boolean).map((o) => o.coachId);
  const where = { ownerId: { in: owners } };
  try {
    await db.$transaction([db.teamRoster.deleteMany({ where }), db.player.deleteMany({ where }),
      db.team.deleteMany({ where }), db.user.deleteMany({ where: { id: { in: owners } } })]);
  } finally { await db.$disconnect(); }
});

it("serializes competing additions, rolls back the rejected profile and preserves role and membership history", async () => {
  const { coachId, teamId } = home;
  for (let i = 0; i < 5; i++) await addMember(coachId, teamId, { player: profile("Home" + i), ...top });
  await expect(readRoster(coachId, teamId, 1, "lineup")).rejects.toMatchObject({ status: 409, code: "HOME_ROSTER_SIZE" });
  const writes = await Promise.allSettled(["A", "B"].map((suffix) =>
    addMember(coachId, teamId, { player: profile("Final" + suffix), ...top })));
  expect(writes.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  expect(writes.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "HOME_ROSTER_FULL" } });
  const roster = await readRoster(coachId, teamId, 1, "lineup");
  expect(roster.activeCount).toBe(6);
  expect(await db.player.count({ where: { ownerId: coachId, gameName: { startsWith: "Final" } } })).toBe(1);
  const initial = roster.active[0];
  await expect(addMember(coachId, teamId, { playerId: initial.player.id, ...top })).rejects.toMatchObject({ code: "ALREADY_ACTIVE" });
  const flex = { primaryRole: "MID" as const, eligibleRoles: ["MID", "TOP"] as ("MID" | "TOP")[] };
  const updated = await changeMember(coachId, teamId, initial.player.id, initial.id, flex);
  expect(updated.id).not.toBe(initial.id);
  expect(updated.eligibleRoles).toEqual(flex.eligibleRoles);
  expect((await changeMember(coachId, teamId, initial.player.id, updated.id, flex)).id).toBe(updated.id);
  await expect(changeMember(coachId, teamId, initial.player.id, initial.id)).rejects.toMatchObject({ code: "STALE_MEMBERSHIP" });
  await changeMember(coachId, teamId, initial.player.id, updated.id);
  const archived = await readRoster(coachId, teamId);
  expect(archived.activeCount).toBe(5);
  expect(archived.history).toHaveLength(2);
  expect(archived.history.find((row) => row.id === initial.id)?.activeTo).toEqual(updated.activeFrom);
  await expect(deletePlayer(coachId, initial.player.id)).rejects.toMatchObject({ code: "RESOURCE_IN_USE" });
  await expect(deleteTeam(coachId, teamId)).rejects.toMatchObject({ code: "RESOURCE_IN_USE" });
  const back = await addMember(coachId, teamId, { playerId: initial.player.id, ...top });
  expect(back.id).not.toBe(updated.id);
  expect((await readRoster(coachId, teamId)).activeCount).toBe(6);
});

it("supports seven opponents and rejects nested foreign IDs without changing the roster", async () => {
  const team = await createTeam(other.coachId, { kind: "OPPONENT", name: "Đối thủ", region: "VN" });
  for (let i = 0; i < 7; i++) await addMember(other.coachId, team.id, { player: profile("Opp" + i), ...top });
  const roster = await readRoster(other.coachId, team.id);
  expect(roster.activeCount).toBe(7);
  expect(roster.meetsHomeSize).toBe(false);
  const member = roster.active[0];
  await expect(addMember(home.coachId, home.teamId, { playerId: member.player.id, ...top })).rejects.toMatchObject({ status: 404 });
  await expect(changeMember(home.coachId, team.id, member.player.id, member.id)).rejects.toMatchObject({ status: 404 });
  await expect(changeMember(home.coachId, home.teamId, member.player.id, member.id)).rejects.toMatchObject({ status: 404 });
  await expect(updatePlayer(home.coachId, member.player.id, { displayName: "Other" })).rejects.toMatchObject({ status: 404 });
  expect((await readRoster(other.coachId, team.id)).activeCount).toBe(7);
});

it("rejects duplicate Riot identities concurrently while allowing separate owners", async () => {
  const first = profile("Unlinked%Player");
  const writes = await Promise.allSettled([first, { ...first, gameName: first.gameName.toLowerCase() }]
    .map((data) => createPlayer(home.coachId, data)));
  expect(writes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(writes.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  const separate = await createPlayer(other.coachId, first);
  const literal = await createPlayer(home.coachId, profile("UnlinkedXPlayer"));
  await expect(updatePlayer(home.coachId, literal.id, { gameName: first.gameName })).rejects.toMatchObject({ status: 409 });
  await deletePlayer(other.coachId, separate.id);
});
