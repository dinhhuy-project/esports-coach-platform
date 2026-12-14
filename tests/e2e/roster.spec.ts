import "dotenv/config";
import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { testDatabaseUrl } from "../database";

test.use({ trace: "off" });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const headers = { origin: "http://127.0.0.1:4173" };
const credentials = () => ({ email: randomUUID() + "@example.test", password: randomUUID() });
const browserCoach = credentials(), apiCoach = credentials();
let browserHome: Awaited<ReturnType<typeof seedDemo>>, apiHome: typeof browserHome;
const profile = (displayName: string) => ({ displayName, gameName: displayName, tagLine: "VN", platform: "VN2" });
const top = { primaryRole: "TOP", eligibleRoles: ["TOP"] };
// Explicit offline fixtures: public creation now requires real Riot verification.
const fixturePlayer = (ownerId: string, name: string, gameName = name) =>
  db.player.create({ data: { ownerId, ...profile(name), gameName } });
const signIn = async (request: APIRequestContext, data: typeof apiCoach) => {
  expect((await request.post("/api/v1/auth/login", { headers, data })).status()).toBe(200);
};

test.beforeAll(async () => {
  browserHome = await seedDemo(db, browserCoach.email, browserCoach.password);
  apiHome = await seedDemo(db, apiCoach.email, apiCoach.password);
});
test.afterAll(async () => {
  const ids = [browserHome, apiHome].filter(Boolean).map((a) => a.coachId);
  const where = { ownerId: { in: ids } };
  try {
    await db.$transaction([db.teamRoster.deleteMany({ where }), db.team.deleteMany({ where }), db.player.deleteMany({ where }),
      db.user.deleteMany({ where: { id: { in: ids } } })]);
  } finally { await db.$disconnect(); }
});

test("manages Flex roles, profiles and membership history across reload and on a narrow screen", async ({ page }, info) => {
  await signIn(page.request, browserCoach);
  await page.goto("/coach");
  await page.getByRole("link", { name: "Đội của tôi" }).click();
  await expect(page.getByText("Cần thêm 6 cầu thủ trước khi đăng ký giải.")).toBeVisible();
  const add = page.getByRole("dialog",{name:"Thêm thành viên",exact:true});
  await page.getByRole("button",{name:"Thêm thành viên",exact:true}).click();
  await add.getByLabel("Tên hiển thị").fill("Minh");
  await expect(add.getByLabel("Game name",{exact:true})).toHaveCount(0);
  await expect(add.getByLabel("Tag line",{exact:true})).toHaveCount(0);
  await add.getByLabel("Riot ID",{exact:true}).fill("MissingTag");
  expect(await add.getByLabel("Riot ID",{exact:true}).evaluate(el=>(el as HTMLInputElement).validity.patternMismatch)).toBe(true);
  await add.getByLabel("Riot ID",{exact:true}).fill("Minh Fixture#VN");
  await add.getByLabel("Vai trò chính").selectOption("MID");
  await add.getByLabel("TOP", { exact: true }).check();
  const submission=page.waitForRequest(req=>req.method()==="POST"&&req.url().endsWith("/roster"));
  await add.getByRole("button", { name: "Thêm vào đội" }).click();
  expect((await submission).postDataJSON().player).toEqual({displayName:"Minh",riotId:"Minh Fixture#VN",platform:"VN2",puuid:null});
  await expect(add.getByRole("alert")).toContainText("Chưa cấu hình Riot API key");
  expect(await db.player.count({where:{ownerId:browserHome.coachId,displayName:"Minh"}})).toBe(0);
  await fixturePlayer(browserHome.coachId, "Minh", "Minh Fixture");
  await page.reload();
  await page.getByRole("button",{name:"Thêm thành viên",exact:true}).click();
  await add.getByLabel("Nguồn hồ sơ").selectOption("existing");
  await add.getByLabel("Cầu thủ đã có", { exact: true }).selectOption({ label: "Minh · Minh Fixture#VN" });
  await add.getByLabel("Vai trò chính").selectOption("MID");
  await add.getByLabel("TOP", { exact: true }).check();
  await add.getByRole("button", { name: "Thêm vào đội" }).click();
  const active = page.locator("article").filter({ hasText: "Minh" });
  await expect(active.getByText("Flex TOP", { exact: false })).toBeVisible();
  await expect(add).toBeHidden();
  await page.getByRole("button",{name:"Thêm thành viên",exact:true}).click();
  await expect(add).toBeVisible();
  await expect(add.getByRole("status")).toHaveCount(0);
  await expect(add.getByRole("button",{name:"Thêm vào đội",exact:true})).toBeEnabled();
  await page.keyboard.press("Escape");
  await active.getByText("Quản lý vai trò").click();
  await active.getByLabel("Vai trò chính").selectOption("TOP");
  await active.getByLabel("SUPPORT", { exact: true }).check();
  await active.getByRole("button", { name: "Lưu vai trò" }).click();
  await expect(active.locator(".row")).toContainText("SUPPORT");
  await page.reload();
  await expect(active.locator(".row")).toContainText("TOP");
  await expect(active.locator(".row")).toContainText("SUPPORT");
  await page.setViewportSize({ width: 1280, height: 840 });
  await expect(active.getByRole("link", { name: "Minh" })).toBeVisible();
  await expect(page.getByText("Đang tải dữ liệu đội và cầu thủ…")).toBeHidden();
  await page.screenshot({ path: info.outputPath("roster-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(active.getByRole("link", { name: "Minh" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("roster-mobile.png"), fullPage: true });
  await active.getByRole("link", { name: "Minh" }).click();
  await expect(page.getByRole("heading", { name: "Minh" })).toBeVisible();
  await expect(page.getByRole("heading", {name:"Định danh Riot",exact:true})).toHaveCount(0);
  await expect(page.getByLabel("PUUID",{exact:true})).toHaveValue("");
  await expect(page.getByLabel("Tên hiển thị")).toBeEnabled();
  for (const label of ["Riot ID", "Máy chủ LoL PC", "PUUID"]) {
    await expect(page.getByLabel(label, {exact:true})).toBeDisabled();
  }
  await page.getByLabel("Tên hiển thị").fill("Minh Flex");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(page.getByRole("heading", { name: "Minh Flex" })).toBeVisible();
  await page.getByRole("link", { name: "Đội nhà DEMO" }).click();
  await active.getByText("Quản lý vai trò").click();
  await active.getByRole("button", { name: "Rút khỏi đội" }).click();
  await expect(page.getByText("Đội chưa có cầu thủ.")).toBeVisible();
  await page.reload();
  const history = page.locator("section").filter({ has: page.getByRole("heading", { name: "Lịch sử thành viên" }) });
  await expect(history.getByRole("link", { name: "Minh Flex" })).toHaveCount(2);
  await page.getByRole("button",{name:"Thêm thành viên",exact:true}).click();
  await add.getByLabel("Nguồn hồ sơ").selectOption("existing");
  await add.getByLabel("Cầu thủ đã có", { exact: true }).selectOption({ label: "Minh Flex · Minh Fixture#VN" });
  await add.getByRole("button", { name: "Thêm vào đội" }).click();
  await expect(active.getByRole("link", { name: "Minh Flex" })).toBeVisible();
});

test("allows managed rosters beyond six, preserves membership checks and strict roles on the real HTTP API", async ({ request }) => {
  const path = "/api/v1/teams/" + apiHome.teamId + "/roster";
  expect((await request.get(path)).status()).toBe(401);
  await signIn(request, apiCoach);
  expect((await request.get(path + "?purpose=lineup")).status()).toBe(409);
  for (let i = 0; i < 5; i++) {
    expect((await request.post(path, { headers, data: { playerId: (await fixturePlayer(apiHome.coachId, "Roster" + i)).id, ...top } })).status()).toBe(201);
  }
  const candidates = await Promise.all(["SixA", "SixB"].map((name) => fixturePlayer(apiHome.coachId, name)));
  const competing = await Promise.all(candidates.map((player) =>
    request.post(path, { headers, data: { playerId: player.id, ...top } })));
  expect(competing.map((res) => res.status()).sort()).toEqual([201, 201]);
  expect((await request.get(path+"?purpose=lineup")).status()).toBe(409);
  const ready = await request.get(path);
  expect(ready.status()).toBe(200);
  const roster = await ready.json();
  expect(roster.activeCount).toBe(7);
  expect(roster.meetsHomeSize).toBe(false);
  const member = roster.active[0];
  const memberPath = path + "/" + member.player.id;
  const invalid = { headers, data: { membershipId: member.id, primaryRole: "TOP", eligibleRoles: ["TOP", "TOP"] } };
  expect((await request.patch(memberPath, invalid)).status()).toBe(422);
  expect((await request.delete(memberPath, { headers, data: { membershipId: member.id } })).status()).toBe(200);
  expect((await request.get(path + "?purpose=lineup")).status()).toBe(200);
  await signIn(request, browserCoach);
  expect((await request.get(path)).status()).toBe(200);
  expect((await request.get("/api/v1/players/" + member.player.id)).status()).toBe(404);
  const cross = await request.post("/api/v1/teams/" + browserHome.teamId + "/roster", { headers, data: { playerId: member.player.id, ...top } });
  expect(cross.status()).toBe(404);
});

test("rejects unverified creation, removes fixture profiles and scopes lists to the signed-in coach", async ({ request }) => {
  await signIn(request, apiCoach);
  expect((await request.post("/api/v1/teams",{headers,data:{name:"Denied",kind:"OPPONENT",region:"VN"}})).status()).toBe(403);
  await db.user.update({where:{id:apiHome.coachId},data:{role:"ADMIN"}});
  const created = await request.post("/api/v1/teams", { headers, data: { name: "Academy", kind: "OPPONENT", region: "VN" } });
  expect(created.status()).toBe(201);
  const { team } = await created.json();
  const path = "/api/v1/teams/" + team.id;
  const teams = (await (await request.get("/api/v1/teams")).json()).teams;
  expect(teams.map((t: { id: string }) => t.id)).toContain(team.id);
  expect(teams.map((t: { id: string }) => t.id)).toContain(browserHome.teamId);
  expect((await request.patch(path, { headers, data: { region: "KR" } })).status()).toBe(200);
  expect((await request.delete(path, { headers, data: {} })).status()).toBe(200);
  expect((await request.get(path)).status()).toBe(404);
  const newPlayer = await request.post("/api/v1/players", { headers, data: profile("Unsigned") });
  expect(newPlayer.status()).toBe(503);
  expect((await newPlayer.json()).error.code).toBe("RIOT_KEY_MISSING");
  expect(await db.player.count({where:{ownerId:apiHome.coachId,displayName:"Unsigned"}})).toBe(0);
  const player = await fixturePlayer(apiHome.coachId, "Unsigned");
  const players = (await (await request.get("/api/v1/players")).json()).players;
  expect(players.map((p: { id: string }) => p.id)).toContain(player.id);
  const playerPath = "/api/v1/players/" + player.id;
  for (const patch of [{gameName:"Changed"}, {tagLine:"OTHER"}, {platform:"KR"}, {puuid:"wrong-puuid"},
    {displayName:"Rejected", gameName:"Changed"}, {}]) {
    expect((await request.patch(playerPath, {headers,data:patch})).status()).toBe(422);
  }
  const unchanged = (await (await request.get(playerPath)).json()).player;
  expect(unchanged).toMatchObject({displayName:"Unsigned",gameName:"Unsigned",tagLine:"VN",platform:"VN2",puuid:null});
  expect((await request.patch(playerPath,{headers,data:{displayName:"Updated name"}})).status()).toBe(200);
  expect((await (await request.get(playerPath)).json()).player).toMatchObject({
    displayName:"Updated name",gameName:"Unsigned",tagLine:"VN",platform:"VN2",puuid:null,
  });
  expect((await request.delete(playerPath, { headers, data: {} })).status()).toBe(200);
  expect((await request.get(playerPath)).status()).toBe(404);
  await db.user.update({where:{id:apiHome.coachId},data:{role:"USER"}});
});

test("opens management pages, shows Riot verification failure and manages a fixture profile", async ({ page }, info) => {
  await page.goto("/coach/teams");
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  await signIn(page.request, browserCoach);
  await page.goto("/coach/teams/" + apiHome.teamId);
  await expect(page.getByRole("heading", { name: "Đội nhà DEMO", exact:true })).toBeVisible();
  await expect(page.getByText("Sửa thông tin đội",{exact:true})).toHaveCount(0);
  await db.user.update({where:{id:browserHome.coachId},data:{role:"ADMIN"}});
  await page.goto("/coach/teams");
  await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo đội"}).click();
  await page.getByLabel("Tên đội").fill("Đối thủ tập luyện");
  await page.getByRole("dialog",{name:"Tạo đội",exact:true}).getByRole("button", { name: "Tạo đội", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đối thủ tập luyện" })).toBeVisible();
  const disclosure = page.getByText("Sửa thông tin đội",{exact:true});
  await disclosure.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Tên đội")).toBeVisible();
  await page.getByLabel("Tên đội").fill("Đối thủ mới");
  await page.getByRole("button", { name: "Lưu thông tin đội" }).click();
  await expect(page.getByRole("heading", { name: "Đối thủ mới" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Quản lý", exact: true });
  await expect(nav.getByRole("link", { name: "Danh sách đội", exact: true })).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await page.locator(".coach-sidebar").boundingBox())!.y).toBeCloseTo(0, 0);
  await page.screenshot({ path: info.outputPath("sidebar-desktop.png") });
  await page.getByText("Xóa đội", { exact: true }).click();
  await page.getByRole("button", { name: "Xác nhận xóa đội" }).click();
  await expect(page.getByRole("heading", { name: "Danh sách đội" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Đối thủ mới" })).toHaveCount(0);
  await page.getByRole("link", { name: "Cầu thủ", exact: true }).click();
  await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo hồ sơ"}).click();
  await page.getByLabel("Tên hiển thị").fill("Lan");
  await page.getByLabel("Riot ID",{exact:true}).fill("Lan Fixture#VN");
  await page.getByRole("dialog",{name:"Tạo hồ sơ",exact:true}).getByRole("button", { name: "Tạo hồ sơ", exact: true }).click();
  await expect(page.getByRole("alert").filter({hasText:"Chưa cấu hình Riot API key"})).toBeVisible();
  await expect(page.getByLabel("Riot ID",{exact:true})).toHaveValue("Lan Fixture#VN");
  expect(await db.player.count({where:{ownerId:browserHome.coachId,displayName:"Lan"}})).toBe(0);
  await page.screenshot({path:info.outputPath("registration-verification-error.png"),fullPage:true});
  const lan = await fixturePlayer(browserHome.coachId, "Lan", "Lan Fixture");
  await page.goto("/coach/players/" + lan.id);
  await expect(page.getByRole("heading", { name: "Lan", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Cầu thủ", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect((await page.locator(".coach-sidebar").boundingBox())!.y).toBeCloseTo(0, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("sidebar-mobile.png") });
  await page.getByText("Xóa hồ sơ", { exact: true }).click();
  await page.getByRole("button", { name: "Xác nhận xóa hồ sơ" }).click();
  await expect(page.getByRole("heading", { name: "Danh sách cầu thủ" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lan", exact: true })).toHaveCount(0);
});

test("loads only the selected team in the player directory, including unassigned profiles", async ({ page }, info) => {
  await signIn(page.request, browserCoach);
  await db.user.update({where:{id:browserHome.coachId},data:{role:"ADMIN"}});
  const post = (url: string, data: Record<string, unknown>) => page.request.post(url, { headers, data });
  const created = await post("/api/v1/teams", { name: "Đội tab đối thủ", kind: "OPPONENT", region: "VN" });
  expect(created.status()).toBe(201);
  const { team } = await created.json();
  const enemy = await fixturePlayer(browserHome.coachId, "Tab Enemy");
  const member = await post("/api/v1/teams/" + team.id + "/roster", { playerId: enemy.id, ...top });
  expect(member.status()).toBe(201);
  await fixturePlayer(browserHome.coachId, "Tab Other");
  await db.team.createMany({data:Array.from({length:8},(_,i)=>({
    ownerId:browserHome.coachId,name:"AAA Đội banner "+String(i+1).padStart(2,"0"),kind:"HOME" as const,region:"VN",
  }))});
  await page.goto("/coach/players");
  const tabs = page.getByRole("navigation", { name: "Lọc cầu thủ theo đội" });
  await expect(tabs.locator('a[href="/coach/players?team='+browserHome.teamId+'"]')).toHaveAttribute("aria-current", "page");
  await expect(tabs).toHaveCSS("display", "flex");
  await expect(tabs.getByRole("link").first()).toHaveText("Đội nhà DEMO");
  await expect(tabs.getByText(/Đội khác [0-9a-f]/)).toHaveCount(0);
  const nextTeams=tabs.getByRole("button",{name:"Các đội tiếp theo",exact:true});
  const previousTeams=tabs.getByRole("button",{name:"Các đội trước",exact:true});
  await expect(nextTeams).toBeVisible();
  await expect(previousTeams).toBeDisabled();
  const teamViewport=tabs.locator(".team-tabs-viewport");
  await nextTeams.click();
  await expect.poll(()=>teamViewport.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await expect(previousTeams).toBeEnabled();
  await previousTeams.click();
  await expect.poll(()=>teamViewport.evaluate(el=>el.scrollLeft)).toBeLessThan(2);

  await expect(page.getByRole("link", { name: "Tab Enemy", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Tab Other", exact: true })).toHaveCount(0);
  await tabs.getByRole("link", { name: "Đội tab đối thủ" }).click();
  await expect(page.getByRole("link", { name: "Tab Enemy", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tab Other", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(tabs.getByRole("link", { name: "Đội tab đối thủ" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Các cầu thủ khác" }).click();
  await expect(page.getByRole("link", { name: "Tab Other", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tab Enemy", exact: true })).toHaveCount(0);
  const search = page.getByRole("searchbox", { name: "Tìm trong danh sách cầu thủ" });
  await search.fill("khong co ket qua 123");
  await expect(page.getByText("Không có kết quả phù hợp.", {exact:true})).toBeVisible();
  await expect(page.getByRole("link", { name: "Tab Other", exact: true })).toHaveCount(0);
  await page.getByRole("button", {name:"Xóa tìm kiếm",exact:true}).click();
  await expect(search).toBeFocused();
  await search.fill("tab other");
  await expect(page.getByRole("link", { name: "Tab Other", exact: true })).toBeVisible();
  await page.getByRole("button", {name:"Xóa tìm kiếm",exact:true}).click();
  await page.screenshot({ path: info.outputPath("player-team-tabs-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("player-team-tabs-mobile.png"), fullPage: true });
  await tabs.getByRole("link", { name: "Đội tab đối thủ" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Tab Enemy", exact: true })).toBeVisible();
  await page.goto("/coach/teams");
  const teamSearch = page.getByRole("searchbox", {name:"Tìm trong các đội",exact:true});
  await teamSearch.fill("doi tab doi thu");
  await expect(page.getByRole("link",{name:"Đội tab đối thủ",exact:true})).toBeVisible();
  await teamSearch.fill("khong ton tai");
  await expect(page.getByRole("link",{name:"Đội tab đối thủ",exact:true})).toHaveCount(0);
  await expect(page.getByText("Không có kết quả phù hợp.",{exact:true})).toBeVisible();
  await db.user.update({where:{id:browserHome.coachId},data:{role:"USER"}});
  await page.goto("/coach/players?team=" + apiHome.teamId);
  await expect(page.getByRole("heading", { name: "Danh sách cầu thủ", exact:true })).toBeVisible();
  await expect(page.locator('a[aria-current="page"][href="/coach/players?team='+apiHome.teamId+'"]')).toBeVisible();
  await expect(page.getByRole("link",{name:"Tab Other",exact:true})).toHaveCount(0);
});
