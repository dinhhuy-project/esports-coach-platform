import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createVerifiedPlayer, addVerifiedMember, type IdentitySource } from "@/modules/players/verified";
import { createTeam } from "@/modules/teams/ownership";
import { addMember } from "@/modules/teams/roster";
import { SyncFault } from "@/integrations/riot/contracts";
import { RiotClient } from "@/integrations/riot/client";
import { POST as playerPost } from "@/app/api/v1/players/route";
import { POST as rosterPost } from "@/app/api/v1/teams/[id]/roster/route";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => db }));
vi.mock("@/modules/auth/session", () => ({ requireCoach: async () => ({ id: owner, role: "USER" }) }));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
let owner: string;
const owners: string[] = [];
const input = () => ({ displayName: "Registration fixture", gameName: randomUUID(), tagLine: "VN", platform: "VN2" });
const roles = { primaryRole: "TOP" as const, eligibleRoles: ["TOP" as const] };
function source() {
  return {
    account: vi.fn<IdentitySource["account"]>().mockResolvedValue({ puuid: randomUUID() }),
    summoner: vi.fn<IdentitySource["summoner"]>().mockResolvedValue({ summonerLevel: 734, profileIconId: 29 }),
    rank: vi.fn<IdentitySource["rank"]>().mockResolvedValue([
      { queueType: "RANKED_SOLO_5x5", tier: "DIAMOND", rank: "II", leaguePoints: 65, wins: 335, losses: 325 },
      { queueType: "RANKED_FLEX_SR", tier: "EMERALD", rank: "III", leaguePoints: 36, wins: 14, losses: 14 },
    ]),
  };
}
beforeEach(async () => {
  owner = (await db.user.create({ data: { email: randomUUID()+"@example.test", passwordHash: "disabled" } })).id;
  owners.push(owner);
});
afterEach(async () => {
  vi.restoreAllMocks();
  const ids = owners.splice(0), where = { ownerId: { in: ids } };
  await db.$transaction([db.teamRoster.deleteMany({ where }), db.player.deleteMany({ where }),
    db.team.deleteMany({ where }), db.user.deleteMany({ where: { id: { in: ids } } })]);
});
afterAll(() => db.$disconnect());

it("verifies identity and platform, then persists avatar, level and both independent ranks", async () => {
  const api = source(), data = input();
  const p = await createVerifiedPlayer(owner, data, api);
  const stored = await db.player.findUniqueOrThrow({ where: { id: p.id } });
  expect(stored.puuid).toBe((await api.account.mock.results[0].value).puuid);
  expect(api.summoner).toHaveBeenCalledWith("VN2", stored.puuid);
  expect(api.rank).toHaveBeenCalledWith("VN2", stored.puuid);
  expect(stored.riotProfile).toMatchObject({ profileIconId: 29, summonerLevel: 734, mastery: null });
  expect(stored.soloRank).toMatchObject({ entry: { tier: "DIAMOND", rank: "II" } });
  expect(stored.flexRank).toMatchObject({ entry: { tier: "EMERALD", rank: "III" } });
});
it("allows an account with no ranked entries and preserves explicit unranked snapshots", async () => {
  const api = source(); api.rank.mockResolvedValue([]);
  const p = await createVerifiedPlayer(owner, input(), api);
  const stored = await db.player.findUniqueOrThrow({ where: { id: p.id } });
  expect(stored.soloRank).toMatchObject({ entry: null });
  expect(stored.flexRank).toMatchObject({ entry: null });
});
it.each([
  ["account", "RIOT_404", 422, "RIOT_ACCOUNT_NOT_FOUND"],
  ["summoner", "RIOT_404", 422, "RIOT_PLATFORM_NOT_FOUND"],
  ["account", "RIOT_401", 503, "RIOT_401"],
  ["summoner", "RIOT_403", 503, "RIOT_403"],
  ["rank", "RIOT_429", 429, "RIOT_429"],
  ["rank", "RIOT_503", 503, "RIOT_503"],
  ["rank", "NETWORK_TIMEOUT", 503, "NETWORK_TIMEOUT"],
  ["account", "RIOT_KEY_MISSING", 503, "RIOT_KEY_MISSING"],
] as const)("does not create partial data when %s fails with %s", async (method, code, status, expectedCode) => {
  const api = source(); api[method].mockRejectedValue(new SyncFault(code, 2000));
  await expect(createVerifiedPlayer(owner, input(), api)).rejects.toMatchObject({ status, code: expectedCode });
  expect(await db.player.count({ where: { ownerId: owner } })).toBe(0);
});
it("rejects unsupported platforms, mismatched PUUID and missing icon evidence without saving", async () => {
  const api = source();
  await expect(createVerifiedPlayer(owner, { ...input(), platform: "WR" }, api)).rejects.toMatchObject({ status: 422 });
  expect(api.account).not.toHaveBeenCalled();
  await expect(createVerifiedPlayer(owner, { ...input(), puuid: "wrong-puuid" }, api)).rejects.toMatchObject({ code: "RIOT_IDENTITY_MISMATCH" });
  api.summoner.mockResolvedValue({ summonerLevel: 734 });
  await expect(createVerifiedPlayer(owner, input(), api)).rejects.toMatchObject({ status: 503 });
  expect(await db.player.count({ where: { ownerId: owner } })).toBe(0);
});
it("keeps duplicate creation safe under concurrent verification", async () => {
  const api = source(), data = input();
  const results = await Promise.allSettled([createVerifiedPlayer(owner, data, api), createVerifiedPlayer(owner, data, api)]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
  expect(await db.player.count({ where: { ownerId: owner } })).toBe(1);
});
it("verifies additional roster profiles beyond six and checks ownership before network", async () => {
  const api = source(), team = await createTeam(owner, { name: "Home", kind: "HOME", region: "VN" });
  await expect(addVerifiedMember(owner, randomUUID(), { player: input(), ...roles }, api)).rejects.toMatchObject({ status: 404 });
  expect(api.account).not.toHaveBeenCalled();
  for (let i = 0; i < 6; i++) await addMember(owner, team.id, { player: input(), ...roles });
  await expect(addVerifiedMember(owner, team.id, { player: input(), ...roles }, api)).resolves.toMatchObject({primaryRole:"TOP"});
  expect(await db.player.count({ where: { ownerId: owner } })).toBe(7);
  const enemy = await createTeam(owner, { name: "Enemy", kind: "OPPONENT", region: "VN" });
  api.account.mockResolvedValue({puuid:randomUUID()});
  const member = await addVerifiedMember(owner, enemy.id, { player: input(), ...roles }, api);
  expect((await db.player.findUniqueOrThrow({ where: { id: member.player.id } })).riotProfile).toMatchObject({ profileIconId: 29 });
  const calls = api.account.mock.calls.length;
  const existing = await db.player.findFirstOrThrow({ where: { ownerId: owner, id: { not: member.player.id } } });
  await addVerifiedMember(owner, enemy.id, { playerId: existing.id, ...roles }, api);
  expect(api.account).toHaveBeenCalledTimes(calls);
});
it("uses verification in both public POST handlers and rejects client-supplied snapshots", async () => {
  const api = source();
  vi.spyOn(RiotClient.prototype, "account").mockImplementation(api.account);
  vi.spyOn(RiotClient.prototype, "summoner").mockImplementation(api.summoner);
  vi.spyOn(RiotClient.prototype, "rank").mockImplementation(api.rank);
  const request = (path: string, body: object) => new NextRequest("http://localhost"+path, {
    method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(body),
  });
  for(const riotId of ["MissingTag","Name#","Name#VN#Extra"]){
    expect((await playerPost(request("/api/v1/players",{displayName:"Invalid",riotId,platform:"VN2"}))).status).toBe(422);
  }
  expect(api.account).not.toHaveBeenCalled();
  const created = await playerPost(request("/api/v1/players", {displayName:"Hưng",riotId:"  Số 10 Cổ Điển # 4204 ",platform:"vn2"}));
  expect(created.status).toBe(201);
  const { player } = await created.json();
  expect(api.account).toHaveBeenCalledWith("VN2","Số 10 Cổ Điển","4204");
  expect(player).toMatchObject({gameName:"Số 10 Cổ Điển",tagLine:"4204"});
  expect(player).not.toHaveProperty("riotId");
  expect((await db.player.findUniqueOrThrow({ where: { id: player.id } })).riotProfile).toMatchObject({ summonerLevel: 734 });
  expect((await playerPost(request("/api/v1/players", { ...input(), soloRank: {} }))).status).toBe(422);
  api.account.mockRejectedValue(new SyncFault("RIOT_404"));
  const team = await createTeam(owner, { name: "Home", kind: "HOME", region: "VN" });
  const denied = await rosterPost(request("/api/v1/teams/"+team.id+"/roster", { player: input(), ...roles }),
    { params: Promise.resolve({ id: team.id }) });
  expect(denied.status).toBe(422);
  expect(await db.teamRoster.count({ where: { teamId: team.id } })).toBe(0);
  expect(await db.player.count({ where: { ownerId: owner } })).toBe(1);
  const calls=api.account.mock.calls.length;
  const context={params:Promise.resolve({id:team.id})};
  for(const player of [
    {displayName:"Bad",riotId:"NoTag",platform:"VN2"},
    {displayName:"Bad",riotId:"Name#VN",gameName:"Conflicting",platform:"VN2"},
    {displayName:"Bad",riotId:"Name#VN",riotProfile:{},platform:"VN2"},
  ]){
    expect((await rosterPost(request("/api/v1/teams/"+team.id+"/roster",{player,...roles}),context)).status).toBe(422);
  }
  expect(api.account).toHaveBeenCalledTimes(calls);
  api.account.mockResolvedValue({puuid:randomUUID()});
  const added=await rosterPost(request("/api/v1/teams/"+team.id+"/roster",
    {player:{displayName:"Member",riotId:"Member Name#TAG",platform:"VN2"},...roles}),context);
  expect(added.status).toBe(201);
  const {member}=await added.json();
  expect(api.account).toHaveBeenLastCalledWith("VN2","Member Name","TAG");
  const saved=await db.player.findUniqueOrThrow({where:{id:member.player.id}});
  expect(saved).toMatchObject({gameName:"Member Name",tagLine:"TAG"});
  expect(saved.riotProfile).toMatchObject({profileIconId:29,summonerLevel:734});
  expect(saved.soloRank).toMatchObject({entry:{tier:"DIAMOND"}});
  expect(saved.flexRank).toMatchObject({entry:{tier:"EMERALD"}});
});
