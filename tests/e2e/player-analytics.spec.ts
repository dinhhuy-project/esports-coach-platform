import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { profileSchema } from "../../src/engines/player/types";
import { seedAnalyticsDemo } from "../../prisma/analytics-demo";
import { testDatabaseUrl } from "../database";

test.use({ trace: "off" });
test("calculates, persists and navigates Flex evidence on desktop and mobile", async ({
  page,
  playwright,
}, info) => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const creds = () => ({ email: crypto.randomUUID() + "@example.test", password: crypto.randomUUID() });
  const a = creds(),
    b = creds(),
    owners: string[] = [];
  const headers = { origin: "http://127.0.0.1:4173" };
  const other = await playwright.request.newContext({ baseURL: headers.origin });
  try {
    for (const login of [a, b]) owners.push((await seedDemo(db, login.email, login.password)).coachId);
    const player = await seedAnalyticsDemo(db, owners[0]);
    const api = "/api/v1/players/" + player + "/profiles";
    expect((await other.get(api)).status()).toBe(401);
    for (const [client, data] of [
      [other, b],
      [page.request, a],
    ] as const)
      expect((await client.post("/api/v1/auth/login", { headers, data })).status()).toBe(200);
    expect((await other.get(api)).status()).toBe(404);
    expect((await other.post(api, { headers, data: {} })).status()).toBe(404);
    expect((await page.request.post(api, { headers, data: { limit: 100 } })).status()).toBe(422);
    expect((await page.request.get(api + "?role=FLEX")).status()).toBe(422);
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.goto("/coach/players/" + player);
    await page.getByRole("link", { name: "Phân tích theo vai trò" }).click();
    await expect(page.getByRole("heading", { name: "Chưa có hồ sơ TOP" })).toBeVisible();
    await expect(page.getByRole("heading",{name:"Cửa sổ phân tích"})).toHaveCount(0);
    await page.request.post(api,{headers,data:{source:"DEMO"}});
    await page.goto("/coach/players/"+player+"/analytics?source=DEMO");
    await expect(page.getByRole("heading", { name: "Hiệu suất · TOP" })).toBeVisible();
    const {
      profiles: [profile],
    } = await (await page.request.get(api + "?source=DEMO&role=TOP")).json();
    expect(profile.sample).toBe(7);
    const { overview } = await (await page.request.get(api+"?source=DEMO")).json();
    const card = page.getByRole("region", {name:"Chỉ số hiệu suất từ trận đấu"});
    await expect(card.locator(".performance-metric")).toHaveCount(7);
    const cardInfo = card.getByRole("button",{name:"Thông tin Chỉ số hiệu suất",exact:true});
    await cardInfo.hover();
    await expect(page.getByRole("tooltip")).toContainText("Bảy chỉ số");
    await cardInfo.focus();
    await cardInfo.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await cardInfo.blur();
    await expect(card.locator('[data-metric="dpm"] strong')).toHaveText(overview.damagePerMinute.mean.toLocaleString("vi-VN",{maximumFractionDigits:2}));
    await expect(card.locator("meter")).toHaveCount(7);
    await expect(card.locator(".radar-evidence-area")).toBeVisible();
    const leftCard = (await card.boundingBox())!;
    const rightStack = (await page.locator(".analytics-overview-pair > .analytics-side-stack").last().boundingBox())!;
    expect(rightStack.x).toBeGreaterThan(leftCard.x + leftCard.width - 1);
    await card.screenshot({path:info.outputPath("performance-desktop.png")});
    await expect(page.getByRole("columnheader", {name:"Penta Kill"})).toHaveCount(0);
    await expect(page.getByRole("columnheader", {name:"Double Kill"})).toHaveCount(0);
    const table = page.getByRole("table", { name: /Tất cả vai trò/ });
    await expect(table).toBeVisible();
    const names = table.locator("tbody tr:not(.champ-total) th");
    const nameList = await names.allTextContents();
    expect(nameList.length).toBeGreaterThan(1);
    const nameHeader = table.getByRole("columnheader", { name: "Tướng", exact: true });
    await nameHeader.getByRole("button").click();
    await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
    await expect(names).toHaveText([...nameList].sort((a,b) => a.localeCompare(b, "vi")));
    await nameHeader.getByRole("button").press("Enter");
    await expect(names).toHaveText([...nameList].sort((a,b) => b.localeCompare(a, "vi")));
    const gamesHeader = table.getByRole("columnheader", { name: "Đã chơi" });
    await gamesHeader.getByRole("button").click();
    const records = await table.locator("tbody tr:not(.champ-total) .champ-record").evaluateAll((rows) => rows.map((r) => Number(r.getAttribute("title")!.split(" ")[0])));
    expect(records).toEqual([...records].sort((a,b) => b-a));
    await expect(table.locator(".champ-total .total-champ-icon")).toHaveText("Σ");
    await expect(table.locator("tbody tr:not(.champ-total) .champ-index")).toHaveText(records.map((_,i) => String(i+1)));
    await expect(table.locator(".champ-total th")).toHaveText("ΣTất cả tướng");
    await expect.poll(() => table.locator("img").evaluateAll((images) =>
      images.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await page.getByRole("button", { name: "Tỷ lệ thắng", exact: true }).filter({hasNot: page.locator("span")}).click();
    await expect(page.locator(".chart-mode")).toHaveAttribute("aria-pressed","true");
    await page.getByRole("link", { name: "Xếp hạng Linh hoạt" }).click();
    await expect(page.getByRole("heading", { name: "Chưa có hồ sơ TOP" })).toBeVisible();
    await expect(page).toHaveURL(/queueId=440/);
    await page.request.post(api,{headers,data:{source:"DEMO",queueId:440}});
    await page.reload();
    await expect(page.getByRole("link", {name:"Xếp hạng Linh hoạt",exact:true})).toHaveAttribute("aria-current","page");
    await expect(page.getByText("Chưa có mẫu phân tích cho hàng chờ và nguồn này.")).toBeVisible();
    const flex = await db.match.create({ data: { ownerId: owners[0], externalMatchId: "FLEX_TEST_1", source: "DEMO",
      queueId: 440, durationSeconds: 1800, patch: "16.23", playedAt: new Date(Date.now() - 86400000), winningSide: "RED" } });
    await db.matchParticipant.create({ data: { ownerId: owners[0], matchId: flex.id, playerId: player,
      participantSlot: 1, side: "BLUE", role: "TOP", championId: 86, stats: { kills: 2, deaths: 2, assists: 5 } } });
    await page.request.post(api,{headers,data:{source:"DEMO",queueId:440}});
    await page.reload();
    await expect(page.getByText("0 thắng / 1 thua · 1 trận có vai trò")).toBeVisible();
    await expect(page.getByRole("table", { name: /Tất cả vai trò/ })).toContainText("3,5");
    await expect(page.locator(".style-radar")).toBeVisible();
    await expect(page.locator(".style-radar .recharts-polar-angle-axis-tick")).toHaveCount(5);
    await expect(page.getByText(/Có dữ liệu ở/).first()).toBeVisible();
    await expect(page.getByRole("heading", {name:"Điểm theo giai đoạn"})).toHaveCount(0);
    await expect(page.getByRole("columnheader", {name:"Sát thương/phút",exact:true})).toHaveCount(0);
    await page.getByRole("link", { name: "Xếp hạng Đơn/Đôi" }).click();
    await expect(page.getByText("DEMO · Solo/Duo", {exact:true})).toBeVisible();
    expect((await page.request.get(api + "?queueId=450")).status()).toBe(422);
    await expect(page.locator(".score-grid strong").first()).toHaveText(
      profile.performance.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + "/100",
    );
    await expect(page.locator(".style-radar .recharts-radar-polygon")).toBeVisible();
    await page.screenshot({ path: info.outputPath("analytics-desktop.png"), fullPage: true });
    await page.getByRole("link", { name: "Trang sau" }).click();
    await expect(page.getByText("Trang 2 / 2")).toBeVisible();
    await page.getByText("M04_DEMO_005", { exact: false }).click();
    await expect(
      page
        .locator("details[open]")
        .filter({ has: page.locator("summary", { hasText: "M04_DEMO_005" }) })
        .getByText("Chênh vàng phút 15 · 1.200", { exact: true }),
    ).toBeVisible();
    const supportTab = page.getByRole("navigation", { name: "Vai trò phân tích" }).getByRole("link", { name: "SUPPORT" });
    await supportTab.scrollIntoViewIfNeeded();
    const beforeTab = await page.evaluate(() => window.scrollY);
    expect(beforeTab).toBeGreaterThan(0);
    await supportTab.click();
    await expect(page.getByText(/5 trận đúng vai trò/)).toBeVisible();
    const roleCard = page.getByRole("region", {name:"Hiệu suất SUPPORT",exact:true});
    await expect(roleCard.getByText("Cỡ mẫu hiệu dụng", {exact:true})).toBeHidden();
    await roleCard.getByText("Chi tiết dữ liệu", {exact:true}).click();
    await expect(roleCard.getByText("Cỡ mẫu hiệu dụng", {exact:true})).toBeVisible();
    await roleCard.getByText("Chi tiết dữ liệu", {exact:true}).click();
    await roleCard.screenshot({path:info.outputPath("role-performance.png")});
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - beforeTab)).toBeLessThan(8);
    const pool = page.locator("article").first();
    await pool.getByText("Điều chỉnh phân loại").click();
    await pool.getByLabel("Phân loại của HLV").selectOption("Comfort");
    await pool.getByLabel("Lý do").fill("Nhận xét mẫu của HLV");
    await pool.getByRole("button", { name: "Lưu phân loại" }).click();
    await expect(pool.getByText(/HLV · Nhận xét mẫu/)).toBeVisible();
    await page.reload();
    await expect(pool.getByText(/HLV · Nhận xét mẫu/)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    // ResponsiveContainer updates in ResizeObserver after viewport resize.
    await expect.poll(() => page.locator(".style-radar").evaluate((chart) => {
      const boundary = chart.getBoundingClientRect();
      return Array.from(chart.querySelectorAll("text")).every((node) => {
        const box = node.getBoundingClientRect();
        return box.left >= boundary.left && box.right <= boundary.right;
      });
    })).toBe(true);
    await page.screenshot({ path: info.outputPath("analytics-mobile.png"), fullPage: true });
    await card.screenshot({path:info.outputPath("performance-mobile.png")});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("navigation", { name: "Vai trò phân tích" }).getByRole("link", { name: "MID" }).click();
    await expect(page.getByText("Chưa có trận phù hợp với vai trò và bộ lọc này.")).toBeVisible();
    await expect(page.locator(".score-grid")).toHaveCount(0);
    await expect(page.locator(".style-radar")).toBeVisible();
    await expect(page.getByText("Có dữ liệu ở 0/5 trục.", {exact:false})).toBeVisible();
    await db.player.update({where:{id:player},data:{soloRank:{
      platform:"VN2",fetchedAt:new Date().toISOString(),entry:{
        queueType:"RANKED_SOLO_5x5",tier:"DIAMOND",rank:"II",leaguePoints:65,wins:335,losses:325,
      },
    }}});
    await db.player.update({ where: {id:player}, data: {riotProfile: {
      fetchedAt: new Date().toISOString(), summonerLevel: 734, profileIconId: 29,
      mastery: [{championId:86,championLevel:43,championPoints:442303},
        {championId:89,championLevel:7,championPoints:368578},
        {championId:40,championLevel:0,championPoints:0}],
    }}});
    await page.route("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/profileicon/29.png",
      (route) => route.fulfill({ path: "tests/fixtures/riot-profile-icon-29.png", contentType: "image/png" }));
    await page.goto("/coach/players/"+player+"/analytics?source=RIOT");
    const accountOverview = page.getByRole("region", { name: "Tài khoản và xếp hạng", exact: true });
    const soloRank = accountOverview.getByRole("region", { name: "Hạng Solo/Duo", exact: true });
    await expect(soloRank).toContainText("Kim Cương 2");
    await expect(soloRank).toContainText("65 LP");
    await expect(accountOverview.getByRole("region", { name: "Hạng Linh hoạt", exact: true })).toBeVisible();
    const levelBadge = accountOverview.getByLabel("Cấp tài khoản 734");
    await expect(levelBadge).toBeVisible();
    expect((await levelBadge.boundingBox())!.height).toBeLessThan(32);
    await expect.poll(() => accountOverview.getByRole("img", { name: "Ảnh đại diện tài khoản Riot" })
      .evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => {
      const summary = document.querySelector(".summary-head")?.getBoundingClientRect();
      const rank = document.querySelector(".rank-card")?.getBoundingClientRect();
      return summary && rank ? rank.top-summary.bottom : -1;
    })).toBeGreaterThanOrEqual(12);
    await expect(soloRank.locator(".rank-record")).toContainText("51%");
    await expect.poll(() => soloRank.locator(".rank-emblem img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await accountOverview.screenshot({path:info.outputPath("rank-card.png")});
    await expect(page.locator(".mastery-tile")).toHaveCount(3);
    await expect(page.getByLabel("Thông thạo cấp 43", {exact:true})).toBeVisible();
    await expect(page.locator(".mastery-points").last()).toContainText("0");
    await expect.poll(() => page.locator(".mastery-grid img").evaluateAll((images) =>
      images.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator(".mastery-panel").screenshot({path:info.outputPath("mastery-mobile.png")});
    await page.setViewportSize({width:1280,height:840});
    await page.locator(".mastery-panel").screenshot({path:info.outputPath("mastery-desktop.png")});
    const snapshot = await db.playerRoleProfile.findFirstOrThrow({where:{playerId:player,role:"TOP",source:"DEMO",queueId:440}});
    const partial = profileSchema.parse(snapshot.profile);
    partial.radar.aggression = {score:71,games:1};
    partial.radar.vision = {score:25.2,games:1};
    partial.radar.survival = {score:46.5,games:1};
    partial.radar.lane = {score:null,games:0};
    partial.radar.objectives = {score:null,games:0};
    await db.playerRoleProfile.updateMany({where:{playerId:player,role:"TOP",source:"DEMO",queueId:440},data:{profile:partial}});
    await page.goto("/coach/players/"+player+"/analytics?source=DEMO&role=TOP&queueId=440");
    await expect(page.locator(".style-radar .radar-evidence-area")).toBeVisible();
    expect((await page.locator(".style-radar .radar-evidence-area").getAttribute("points"))!.trim().split(/\s+/)).toHaveLength(3);
    await page.locator(".style-radar").screenshot({path:info.outputPath("radar-partial-filled.png")});
  } finally {
    await other.dispose();
    const where = { ownerId: { in: owners } };
    await db.$transaction([
      db.matchTimeline.deleteMany({ where: { match: where } }),
      db.matchParticipant.deleteMany({ where }),
      db.match.deleteMany({ where }),
      db.player.deleteMany({ where }),
      db.team.deleteMany({ where }),
      db.user.deleteMany({ where: { id: { in: owners } } }),
    ]);
    await db.$disconnect();
  }
});
