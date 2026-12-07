import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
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
    await page.getByLabel("Nguồn trận").selectOption("DEMO");
    await page.getByRole("button", { name: "Tính và lưu hồ sơ" }).click();
    await expect(page.getByRole("heading", { name: "Hiệu suất · TOP" })).toBeVisible();
    const {
      profiles: [profile],
    } = await (await page.request.get(api + "?source=DEMO&role=TOP")).json();
    expect(profile.sample).toBe(7);
    await expect(page.locator(".score-grid strong").first()).toHaveText(
      profile.performance.toLocaleString("vi-VN", { maximumFractionDigits: 1 }),
    );
    await expect(page.locator(".recharts-radar-polygon")).toBeVisible();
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
    await page
      .getByRole("navigation", { name: "Vai trò phân tích" })
      .getByRole("link", { name: "SUPPORT" })
      .click();
    await expect(page.getByText(/5 trận đúng vai trò/)).toBeVisible();
    const pool = page.locator("article").first();
    await pool.getByText("Điều chỉnh phân loại").click();
    await pool.getByLabel("Phân loại của HLV").selectOption("Comfort");
    await pool.getByLabel("Lý do").fill("Nhận xét mẫu của HLV");
    await pool.getByRole("button", { name: "Lưu phân loại" }).click();
    await expect(pool.getByText(/HLV · Nhận xét mẫu/)).toBeVisible();
    await page.reload();
    await expect(pool.getByText(/HLV · Nhận xét mẫu/)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const labelFits = await page.locator(".style-radar").evaluate((chart) => {
      const boundary = chart.getBoundingClientRect();
      return Array.from(chart.querySelectorAll("text")).every((node) => {
        const box = node.getBoundingClientRect();
        return box.left >= boundary.left && box.right <= boundary.right;
      });
    });
    expect(labelFits).toBe(true);
    await page.screenshot({ path: info.outputPath("analytics-mobile.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("navigation", { name: "Vai trò phân tích" }).getByRole("link", { name: "MID" }).click();
    await expect(page.getByText("Chưa có trận phù hợp với vai trò và bộ lọc này.")).toBeVisible();
    await expect(page.locator(".score-grid strong").first()).toHaveText("Chưa đủ dữ liệu");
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
