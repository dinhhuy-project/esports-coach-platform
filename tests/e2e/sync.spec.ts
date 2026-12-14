import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { testDatabaseUrl } from "../database";

test.use({ trace: "off" });
test("creates a private VN sync, displays missing credentials, and isolates jobs and match history", async ({ page, playwright }, info) => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const headers = { origin: "http://127.0.0.1:4173" };
  const credentials = () => ({ email: crypto.randomUUID() + "@example.test", password: crypto.randomUUID() });
  const a = credentials(), b = credentials();
  const owners: string[] = [];
  const other = await playwright.request.newContext({ baseURL: headers.origin });
  try {
    for (const login of [a, b]) owners.push((await seedDemo(db, login.email, login.password)).coachId);
    const p = await db.player.create({ data: { ownerId: owners[0], displayName: "Fixture Sync", gameName: "Fixture", tagLine: "VN", platform: "VN2" } });
    expect((await other.get("/api/v1/champions")).status()).toBe(401);
    for (const [client, data] of [[page.request, a], [other, b]] as const) {
      expect((await client.post("/api/v1/auth/login", { headers, data })).status()).toBe(200);
    }
    await page.goto("/coach/sync");
    await page.getByRole("link", { name: "Fixture Sync" }).click();
    await expect(page.getByRole("region", { name: "Hạng Solo/Duo", exact: true }).getByText("Chưa đồng bộ hạng.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Chưa có ảnh đại diện Riot" })).toBeVisible();
    const syncPanel=page.locator("section").filter({has:page.getByRole("heading",{name:"Đồng bộ Riot",exact:true})});
    await expect(syncPanel.getByRole("combobox")).toHaveCount(0);
    const starting=page.waitForRequest(r=>r.url().endsWith("/api/v1/sync/jobs")&&r.method()==="POST");
    await page.getByRole("button", { name: "Đồng bộ lịch sử Riot" }).click();
    expect((await starting).postDataJSON()).toMatchObject({count:20,queueId:420});
    await expect(page.getByText("Đồng bộ thất bại", { exact: true })).toBeVisible();
    await expect(page.getByText("Mã đồng bộ · RIOT_KEY_MISSING")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Thử lại từ điểm đã lưu" })).toBeVisible();
    const job = await db.syncJob.findFirstOrThrow({ where: { ownerId: owners[0], playerId: p.id } });
    expect(job.requestedCount).toBe(20);
    expect((await page.request.get("/api/v1/sync/jobs/" + job.id)).status()).toBe(200);
    const path = "/api/v1/sync/jobs/" + job.id;
    expect((await other.get(path)).status()).toBe(404);
    expect((await other.post(path + "/retry", { headers, data: {} })).status()).toBe(404);
    expect((await other.get("/api/v1/players/" + p.id + "/matches")).status()).toBe(404);
    expect((await page.request.get("/api/v1/players/" + p.id + "/matches")).status()).toBe(200);
    expect((await page.request.post("/api/v1/sync/jobs", { headers, data: { playerId: p.id, count: 51 } })).status()).toBe(422);
    expect((await page.request.get("/api/v1/champions?q=Annie")).status()).toBe(200);
    // Resume an explicitly empty, already-fetched fixture list through the normal UI, offline.
    await db.player.update({ where: { id: p.id }, data: { puuid: "offline-fixture" } });
    await db.syncJob.update({ where: { id: job.id }, data: { checkpoint: {
      version: 1, identity: { gameName: "Fixture", tagLine: "VN", platform: "VN2" },
      puuid: "offline-fixture", rankDone: true, catalogVersion: "1.2.3", ids: [],
      index: 0, stored: 0, skipped: 0, missingDetails: 0, missingTimelines: 0,
    } } });
    await page.getByRole("button", { name: "Thử lại từ điểm đã lưu" }).click();
    await expect(page.getByText("Hoàn tất", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Đã xử lý 0 / 0 trận · Đã lưu 0")).toBeVisible();
    await expect.poll(() => db.playerRoleProfile.count({where:{playerId:p.id,source:"RIOT",queueId:420}})).toBe(5);
    const profile=await db.playerRoleProfile.findFirstOrThrow({where:{playerId:p.id,source:"RIOT",queueId:420}});
    expect(profile.profile).toMatchObject({limit:20,queueId:420});
    // Explicit offline match fixtures for both queue tabs and their real champion images.
    await db.champion.createMany({ data: [
      { id: 266, name: "Aatrox", slug: "Aatrox", catalogVersion: "16.24.1" },
      { id: 3, name: "Galio", slug: "Galio", catalogVersion: "16.24.1" },
    ], skipDuplicates: true });
    for (const [queueId, championId] of [[420, 266], [440, 3]]) {
      const match = await db.match.create({ data: {
        ownerId: owners[0], externalMatchId: "VN2_UI_" + crypto.randomUUID(), source: "RIOT",
        queueId, patch: "16.24", durationSeconds: 1800, playedAt: new Date("2026-12-10T10:00:00Z"),
      } });
      await db.matchParticipant.create({ data: {
        ownerId: owners[0], matchId: match.id, participantSlot: 1,
        playerId: p.id, side: "BLUE", role: "MID", championId,
      } });
    }
    const fetchedAt = new Date().toISOString();
    const rank = (queueType: string, tier: string) => ({ platform: "VN2", fetchedAt,
      entry: { queueType, tier, rank: "II", leaguePoints: 65, wins: 335, losses: 325 } });
    await db.player.update({ where: { id: p.id }, data: {
      riotProfile: { fetchedAt, profileIconId: 29, summonerLevel: 734, mastery: null },
      soloRank: rank("RANKED_SOLO_5x5", "EMERALD"), flexRank: rank("RANKED_FLEX_SR", "DIAMOND"),
    } });
    // Serve the real Riot icon from a local fixture so browser checks stay offline.
    await page.route("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/29.png",
      (route) => route.fulfill({ path: "tests/fixtures/riot-profile-icon-29.png", contentType: "image/png" }));
    await page.reload();
    const overview = page.getByRole("region", { name: "Tài khoản và xếp hạng", exact: true });
    await expect(overview.getByLabel("Cấp tài khoản 734")).toBeVisible();
    await expect(overview.getByRole("heading", { name: "Lục Bảo 2", exact: true })).toBeVisible();
    await expect(overview.getByRole("heading", { name: "Kim Cương 2", exact: true })).toBeVisible();
    const avatar = overview.getByRole("img", { name: "Ảnh đại diện tài khoản Riot" });
    await expect.poll(() => avatar.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const avatarBox = (await avatar.boundingBox())!;
    const soloBox = (await overview.getByRole("region", { name: "Hạng Solo/Duo", exact: true }).boundingBox())!;
    const flexBox = (await overview.getByRole("region", { name: "Hạng Linh hoạt", exact: true }).boundingBox())!;
    expect(soloBox.x).toBeGreaterThan(avatarBox.x + avatarBox.width);
    expect(flexBox.x).toBeGreaterThan(soloBox.x);
    const queues = page.getByRole("navigation", { name: "Hàng chờ xếp hạng" });
    const solo = queues.getByRole("link", { name: "Xếp hạng Đơn/Đôi", exact: true });
    const flex = queues.getByRole("link", { name: "Xếp hạng Linh hoạt", exact: true });
    await expect(solo).toHaveAttribute("aria-current", "page");
    await expect(flex).not.toHaveAttribute("aria-current", "page");
    await expect(solo).not.toHaveCSS("background-color", await flex.evaluate((el) => getComputedStyle(el).backgroundColor));
    const image = page.locator(".recent-match img");
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute("src", "/draft/16.24.1/266.png");
    await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await flex.click();
    await expect(flex).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Trận Linh hoạt đã nhập gần nhất" })).toBeVisible();
    await expect(syncPanel.getByRole("combobox")).toHaveCount(0);
    await expect(syncPanel.getByText("Chưa đồng bộ Linh hoạt.",{exact:true})).toBeVisible();
    await expect(syncPanel.getByText(/Queue 420/)).toHaveCount(0);
    await expect(syncPanel.getByText("Hoàn tất",{exact:true})).toHaveCount(0);
    await expect(syncPanel.getByRole("button",{name:"Thử lại từ điểm đã lưu"})).toHaveCount(0);
    const flexStarting=page.waitForResponse(r=>r.url().endsWith("/api/v1/sync/jobs")&&r.request().method()==="POST");
    await page.getByRole("button",{name:"Đồng bộ lịch sử Riot",exact:true}).click();
    const flexResponse=await flexStarting;
    expect(flexResponse.request().postDataJSON()).toMatchObject({count:20,queueId:440});
    expect((await flexResponse.json()).job).toMatchObject({requestedCount:20,queueId:440});
    await expect(page.getByText("Đồng bộ thất bại",{exact:true})).toBeVisible();
    await expect(syncPanel.getByText(/Queue 440/)).toBeVisible();
    await solo.click();
    await expect(solo).toHaveAttribute("aria-current","page");
    await expect(syncPanel.getByText("Hoàn tất",{exact:true})).toBeVisible();
    await expect(syncPanel.getByText(/Queue 440/)).toHaveCount(0);
    await page.reload();
    await expect(syncPanel.getByText(/Queue 420/)).toBeVisible();
    await expect(syncPanel.getByText("Đồng bộ thất bại",{exact:true})).toHaveCount(0);
    await flex.click();
    await expect(flex).toHaveAttribute("aria-current", "page");
    await page.reload();
    await expect(syncPanel.getByText(/Queue 440/)).toBeVisible();
    await expect(syncPanel.getByText("Đồng bộ thất bại",{exact:true})).toBeVisible();
    await expect(syncPanel.getByText(/Queue 420/)).toHaveCount(0);
    await expect(solo).not.toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Trận Linh hoạt đã nhập gần nhất" })).toBeVisible();
    await expect(image).toHaveAttribute("src", "/draft/16.24.1/3.png");
    await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: info.outputPath("player-history-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(flex).toBeVisible();
    await expect(overview.getByRole("heading", { name: "Kim Cương 2", exact: true })).toBeVisible();
    await expect(overview.getByLabel("Cấp tài khoản 734")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: info.outputPath("player-history-mobile.png"), fullPage: true });
    await page.unroute("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/29.png");
    await page.route("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/29.png",
      (route) => route.abort());
    await page.reload();
    await expect(page.getByRole("img", { name: "Chưa có ảnh đại diện Riot" })).toBeVisible();
    await expect(page.getByLabel("Cấp tài khoản 734")).toBeVisible();
  } finally {
    await other.dispose();
    const where = { ownerId: { in: owners } };
    await db.$transaction([db.syncJob.deleteMany({ where }), db.matchParticipant.deleteMany({ where }),
      db.match.deleteMany({ where }), db.player.deleteMany({ where }), db.team.deleteMany({ where }),
      db.user.deleteMany({ where: { id: { in: owners } } })]);
    await db.$disconnect();
  }
});
