import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { seedScoutingDemo } from "../../prisma/scouting-demo";
import { testDatabaseUrl } from "../database";
import { removeLineupFixtures } from "../fixtures/lineup-db";
test.use({ trace: "off" });
test("generates four layers, edits coach instructions independently and reopens the finalized version", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const owners: string[] = [],
    headers = { origin: "http://127.0.0.1:4173" };
  const post = (url: string, data: Record<string, unknown>) => page.request.post(url, { headers, data });
  try {
    const credentials = { email: crypto.randomUUID() + "@example.test", password: crypto.randomUUID() };
    const home = await seedDemo(db, credentials.email, credentials.password);
    owners.push(home.coachId);
    await seedLineupDemo(db, home.coachId, home.teamId);
    const { opponentId } = await seedScoutingDemo(db, home.coachId);
    expect(
      (
        await post("/api/v1/preparations/" + crypto.randomUUID() + "/generate", { expectedRevision: 0 })
      ).status(),
    ).toBe(401);
    expect((await post("/api/v1/auth/login", credentials)).status()).toBe(200);
    const created = await post("/api/v1/preparations", await fixtureTournament(db,home.coachId,home.teamId,opponentId));
    expect(created.status()).toBe(201);
    const id = (await created.json()).id,
      api = "/api/v1/preparations/" + id;
    expect((await post(api + "/generate", { expectedRevision: 0 })).status()).toBe(409);
    expect(
      (await post(api + "/generate", { expectedRevision: 0, draft: { status: "CONFIRMED" } })).status(),
    ).toBe(422);
    expect((await post(api + "/lineups", { expectedRevision: 0, source: "DEMO" })).status()).toBe(200);
    const option = (await (await page.request.get(api)).json()).options[0];
    expect((await post("/api/v1/lineups/" + option.id + "/confirm", { expectedRevision: 1 })).status()).toBe(
      200,
    );
    const report = await post("/api/v1/opponents/" + opponentId + "/scout", { source: "DEMO" });
    expect(report.status()).toBe(201);
    expect((await post(api + "/scouting", { reportId: (await report.json()).id })).status()).toBe(200);
    await page.goto("/coach/teams/" + home.teamId + "/lineups?prep=" + id);
    await page.getByRole("link", { name: "Kế hoạch chiến thuật" }).click();
    await page.getByRole("button", { name: "Sinh chiến thuật" }).click();
    for (const n of [1, 2, 3, 4])
      await expect(page.getByRole("heading", { name: new RegExp("^Lớp " + n) })).toBeVisible();
    await expect(page.locator("article")).toHaveCount(5);
    await expect(page.getByText(/Flex · 2 trận đủ năm người/)).toBeVisible();
    await page.getByText("Chỉnh chỉ dẫn của HLV").click();
    await page.getByLabel("Chỉ dẫn HLV cho TOP").fill("Giữ nhịp lính theo HLV.");
    await expect(page.getByRole("button", { name: "Chốt chiến thuật đã lưu" })).toBeDisabled();
    await page.getByRole("button", { name: "Lưu chỉnh sửa" }).click();
    await expect(page.getByRole("heading", { name: "Phiên bản 2 · Bản nháp" })).toBeVisible();
    await page.getByRole("button", { name: "Chốt chiến thuật đã lưu" }).click();
    await expect(page.getByRole("heading", { name: "Phiên bản 3 · Đã chốt" })).toBeVisible();
    await page.reload();
    await expect(page.locator("article").filter({ hasText: "Giữ nhịp lính theo HLV." })).toContainText(
      "Đề xuất",
    );
    await expect(page.getByRole("heading", { name: "Phiên bản 3 · Đã chốt" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lớp 4 · Nhiệm vụ theo vai trò" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.screenshot({ path: info.outputPath("tactics-desktop.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { name: "Phiên bản 3 · Đã chốt" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("tactics-mobile.png"), fullPage: true });
    await page.getByRole("link", { name: "Phiên bản trước" }).click();
    await expect(page.getByRole("heading", { name: "Phiên bản 2 · Bản nháp" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Phiên bản trước" })).toHaveAttribute("href", /revision=1$/);
    await page.getByRole("link", { name: "Phiên bản trước" }).click();
    await expect(page.getByRole("heading", { name: "Phiên bản 1 · Bản nháp" })).toBeVisible();
    await expect(page.getByText("Giữ nhịp lính theo HLV.", { exact: false })).toHaveCount(0);
  } finally {
    try {
      await removeLineupFixtures(db, owners);
    } finally {
      await db.$disconnect();
    }
  }
});
