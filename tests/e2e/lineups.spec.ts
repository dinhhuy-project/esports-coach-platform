import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { testDatabaseUrl } from "../database";
test.use({ trace: "off" });
test("selects pair roles, compares alternatives and reopens a confirmed lineup", async ({
  page,
  playwright,
}, info) => {
  test.setTimeout(60000);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const owners: string[] = [],
    headers = { origin: "http://127.0.0.1:4173" };
  const other = await playwright.request.newContext({ baseURL: headers.origin });
  const creds = () => ({ email: crypto.randomUUID() + "@example.test", password: crypto.randomUUID() });
  try {
    const a = creds(),
      b = creds(),
      home = await seedDemo(db, a.email, a.password);
    owners.push(home.coachId);
    owners.push((await seedDemo(db, b.email, b.password)).coachId);
    const ids = await seedLineupDemo(db, home.coachId, home.teamId);
    const matrix = "/api/v1/teams/" + home.teamId + "/synergy?source=DEMO";
    expect((await other.get(matrix)).status()).toBe(401);
    for (const [client, data] of [
      [page.request, a],
      [other, b],
    ] as const)
      expect((await client.post("/api/v1/auth/login", { headers, data })).status()).toBe(200);
    expect((await other.get(matrix)).status()).toBe(200);
    for (const id of ids)
      expect(
        (
          await page.request.post("/api/v1/players/" + id + "/profiles", { headers, data: { source: "DEMO" } })
        ).status(),
      ).toBe(200);
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.goto("/coach/teams/" + home.teamId);
    await page.getByRole("link", { name: "Phối hợp và đội hình" }).click();
    const tabs=page.getByRole("navigation",{name:"Loại ma trận phối hợp",exact:true});
    await expect(tabs.getByRole("link",{name:"Ma trận Linh hoạt",exact:true})).toHaveAttribute("aria-current","page");
    await tabs.getByRole("link",{name:"Ma trận Đơn/đôi",exact:true}).click();
    await expect(page.getByText("15 cặp cầu thủ",{exact:true})).toBeVisible();
    await page.getByLabel("Nguồn dữ liệu").selectOption("DEMO");
    await page.evaluate(() => { document.documentElement.dataset.filterNavigation = "retained"; });
    await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
    await expect(page).toHaveURL(/source=DEMO/);
    await expect(page.getByText(/DEMO · Solo\/Duo 420/)).toBeVisible();
    await expect(page.getByText("15 cặp cầu thủ")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.filterNavigation)).toBe("retained");
    await page.getByRole("button", { name: "An · DEMO và Bảo · DEMO", exact: true }).click();
    await expect(page.getByText(/6 trận chung đúng bên/)).toBeVisible();
    await page.getByLabel("Vai trò của An · DEMO").selectOption("MID");
    await expect(page.getByText(/0 trận chung đúng bên/)).toBeVisible();
    const registration=await fixtureTournament(db,home.coachId,home.teamId);
    const created=await page.request.post("/api/v1/preparations",{headers,data:registration});
    expect(created.status()).toBe(201);
    const createdPrep=(await created.json()).id;
    await page.goto("/coach/teams/"+home.teamId+"/lineups?matrix=solo&source=DEMO&prep="+createdPrep);
    await expect(page.getByRole("heading", { name: "Khóa vị trí" })).toBeVisible();
    await page.locator('select[name="TOP"]').selectOption(ids[0]);
    await page.locator('select[name="BENCH"]').selectOption(ids[0]);
    await page.getByRole("button", { name: "Sinh đội hình" }).click();
    await expect(page.getByText("Một cầu thủ bị khóa vào nhiều vị trí.")).toBeVisible();
    await page.locator('select[name="TOP"]').selectOption("");
    await page.locator('select[name="BENCH"]').selectOption("");
    await page.getByRole("button", { name: "Sinh đội hình" }).click();
    await expect(page.getByText(/6 phương án hợp lệ/)).toBeVisible();
    const prepId = new URL(page.url()).searchParams.get("prep")!,
      path = "/api/v1/preparations/" + prepId;
    expect((await other.get(path)).status()).toBe(404);
    expect((await page.request.post(path + "/lineups", { headers, data: { expectedRevision: 0 } })).status()).toBe(
      409,
    );
    const p = await (await page.request.get(path)).json();
    expect(p.options).toHaveLength(6);
    await page.getByLabel("Mục tiêu so sánh").selectOption("CONTROL");
    await page.getByLabel("Phương án đang xem").selectOption({ index: 1 });
    await page.getByLabel("Phương án đối chiếu").selectOption({ index: 0 });
    await expect(page.getByRole("table", { name: "Chênh lệch so với phương án đối chiếu" })).toBeVisible();
    const picked = await page.getByLabel("Phương án đang xem").inputValue();
    expect(
      (
        await other.post("/api/v1/lineups/" + picked + "/confirm", { headers, data: { expectedRevision: 1 } })
      ).status(),
    ).toBe(404);
    await page.screenshot({ path: info.outputPath("lineups-desktop.png"), fullPage: true });
    await page.getByRole("button", { name: "Xác nhận đội hình này" }).click();
    await expect(page.getByRole("heading", { name: "Đội hình đã xác nhận" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Đội hình đã xác nhận" })).toBeVisible();
    expect((await (await page.request.get(path)).json()).confirmation).toMatchObject({
      optionId: picked,
      objective: "CONTROL",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const matrixRegion = page.getByRole("region", { name: "Ma trận phối hợp cuộn ngang" });
    const rowHeader = matrixRegion.getByRole("rowheader").first();
    const initial = await rowHeader.boundingBox();
    expect(initial?.width).toBeGreaterThanOrEqual(88);
    const scrollDistance = await matrixRegion.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      return el.scrollLeft;
    });
    expect(scrollDistance).toBeGreaterThan(0);
    expect((await rowHeader.boundingBox())?.x).toBeCloseTo(initial!.x, 0);
    await matrixRegion.evaluate((el) => { el.scrollLeft = 0; });
    await page.screenshot({ path: info.outputPath("lineups-mobile.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await other.dispose();
    try {
      await removeLineupFixtures(db, owners);
    } finally {
      await db.$disconnect();
    }
  }
});
