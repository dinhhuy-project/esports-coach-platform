import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { seedScoutingDemo } from "../../prisma/scouting-demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { testDatabaseUrl } from "../database";
test.use({ trace: "off" });
test("reviews opponent evidence and reopens the same confirmed report from preparation", async ({
  page,
  playwright,
}, info) => {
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
    const { opponentId, ids } = await seedScoutingDemo(db, home.coachId);
    const api = "/api/v1/opponents/" + opponentId + "/scout";
    expect((await page.request.post(api, { headers, data: {} })).status()).toBe(401);
    for (const [client, data] of [
      [page.request, a],
      [other, b],
    ] as const)
      expect((await client.post("/api/v1/auth/login", { headers, data })).status()).toBe(200);
    expect((await other.post(api, { headers, data: { source: "DEMO" } })).status()).toBe(404);
    expect((await page.request.post(api, { headers, data: { patch: "bad" } })).status()).toBe(422);
    const create = await page.request.post("/api/v1/preparations", {
      headers,
      data: await fixtureTournament(db,home.coachId,home.teamId,opponentId),
    });
    expect(create.status()).toBe(201);
    const unknownMember = { playerId:ids[4], primaryRole:null, eligibleRoles:[] };
    expect((await page.request.post("/api/v1/teams/"+home.teamId+"/roster",{headers,data:unknownMember})).status()).toBe(422);
    const prep = (await create.json()).id;
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.goto("/coach/teams/" + opponentId);
    await expect(
      page
        .locator("article .row")
        .filter({ has: page.getByRole("link", { name: "Mây · DEMO" }) })
        .getByText("Chưa rõ vai trò", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Báo cáo đối thủ" }).click();
    await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo báo cáo"}).click();
    await page.getByRole("dialog",{name:"Tạo báo cáo",exact:true}).getByRole("button", { name: "Tạo báo cáo", exact: true }).click();
    await expect(page.getByText(/Riot ID chưa xác minh/)).toHaveCount(6);
    await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo báo cáo"}).click();
    await page.getByLabel("Nguồn dữ liệu").selectOption("DEMO");
    await page.getByRole("dialog",{name:"Tạo báo cáo",exact:true}).getByRole("button", { name: "Tạo báo cáo", exact: true }).click();
    await expect(page.getByText(/2 trận xác minh/)).toBeVisible();
    await expect(page.getByText(/Tử vong trước phút 15 · 8\/15/)).toBeVisible();
    await page.getByText(/Garen · .*Ứng viên chuyên tướng/).click();
    await expect(page.getByText(/Chọn 10\/16/)).toBeVisible();
    await page.getByText("Xem trận Flex và năm cầu thủ").click();
    await expect(page.getByText(/M06_DEMO_016/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("scouting-desktop.png"), fullPage: true });
    const id = new URL(page.url()).searchParams.get("report")!;
    expect((await other.get(api + "?report=" + id)).status()).toBe(404);
    await page.getByLabel("Hồ sơ đối đầu").selectOption(prep);
    await page.getByRole("button", { name: "Chốt bản đang xem" }).click();
    await expect(page.getByText(/Đã chốt báo cáo/)).toBeVisible();
    await db.player.update({ where: { id: ids[0] }, data: { displayName: "Tên mới · DEMO" } });
    expect((await page.request.post(api, { headers, data: { source: "DEMO" } })).status()).toBe(201);
    await expect(page.getByRole("link",{name:"Quay lại hồ sơ chuẩn bị",exact:true})).toHaveCount(0);
    await expect(page.locator("main header").getByRole("link", { name: "Quay lại", exact:true })).toHaveAttribute("href","/coach/preparations/"+prep);
    await page.locator("main header").getByRole("link", { name: "Quay lại", exact:true }).click();
    await expect(page).toHaveURL("/coach/preparations/"+prep);
    await page.getByRole("region",{name:"Tiến trình chuẩn bị trận"}).getByRole("button",{name:"Chọn đội hình",exact:true}).click();
    await page.getByRole("link",{name:"Phân tích Flex và chọn đội hình →",exact:true}).click();
    await page.getByRole("link", { name: "Mở báo cáo đối thủ đã chốt" }).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("report") === id);
    await page.reload();
    expect(new URL(page.url()).searchParams.get("report")).toBe(id);
    await expect(page.getByRole("link", { name: "Sơn · DEMO", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("scouting-mobile.png"), fullPage: true });
  } finally {
    await other.dispose();
    try {
      await removeLineupFixtures(db, owners);
    } finally {
      await db.$disconnect();
    }
  }
});
