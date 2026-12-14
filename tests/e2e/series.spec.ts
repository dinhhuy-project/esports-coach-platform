import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { testDatabaseUrl } from "../database";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import type { SeriesView } from "../../src/modules/series/service";
test.use({ trace: "off" });
test("registers actual picks, explains locks on both sides and preserves invalidated Fearless scenarios", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) }),
    owners: string[] = [];
  const headers = { origin: "http://127.0.0.1:4173" };
  const post = (url: string, data: unknown) => page.request.post(url, { headers, data });
  try {
    const email = crypto.randomUUID() + "@example.test",
      password = crypto.randomUUID(),
      home = await seedDemo(db, email, password);
    owners.push(home.coachId);
    await seedLineupDemo(db, home.coachId, home.teamId);
    expect((await post("/api/v1/series", { preparationId: crypto.randomUUID(), bestOf: 5 })).status()).toBe(
      401,
    );
    await post("/api/v1/auth/login", { email, password });
    const prep = (await (await post("/api/v1/preparations", await fixtureTournament(db,home.coachId,home.teamId,null,{draftMode:"FEARLESS",bestOf:3}))).json()).id;
    const api = "/api/v1/preparations/" + prep;
    await post(api + "/lineups", { source: "DEMO", expectedRevision: 0 });
    const option = (await (await page.request.get(api)).json()).options[0];
    await post("/api/v1/lineups/" + option.id + "/confirm", { expectedRevision: 1 });
    await page.goto("/coach/preparations/" + prep + "/drafts");
    await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo series Fearless"}).click();
    await page.getByRole("dialog",{name:"Tạo series Fearless",exact:true}).getByRole("button", { name: "Tạo series Fearless", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Series Fearless · BO3" })).toBeVisible();
    const url = page.url().split("?")[0],
      sid = url.split("/").at(-1)!;
    const data: SeriesView = await (await page.request.get("/api/v1/series/" + sid)).json();
    const ids = data.catalog.map((c) => String(c.id));
    await page.getByRole("link", { name: "Ván 2", exact: true }).click();
    await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Mở draft ván 2"}).click();
    await page.getByRole("dialog",{name:"Tạo draft ván 2",exact:true}).getByRole("button", { name: "Mở draft ván 2", exact: true }).click();
    await expect(page).toHaveURL(/\/drafts\?draft=[\da-f-]+$/);
    await expect(page.getByText(/Chỉ mô phỏng · thiếu lượt chọn thực tế ván 1/)).toBeVisible();
    const simulated = page.url();
    await page.getByRole("link", { name: "Series BO3 · Ván 2" }).click();
    await page.getByRole("link", { name: "Ván 1", exact: true }).click();
    await page.getByText("Ghi nhận lượt chọn thực tế", { exact: true }).click();
    for (let i = 0; i < 5; i++) {
      await page.getByRole("combobox", { name: "Xanh " + (i + 1), exact: true }).selectOption(ids[i]);
      await page.getByRole("combobox", { name: "Đỏ " + (i + 1), exact: true }).selectOption(ids[i + 5]);
    }
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Xác nhận ván thực tế" }).click();
    await expect(page.getByRole("heading", { name: "Ván 1 · Đã ghi nhận thực tế" })).toBeVisible();
    await page.goto(simulated);
    await expect(page.getByText(/Draft đã mất hiệu lực/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Nhân bản" })).toBeDisabled();
    await page.getByRole("link", { name: "Series BO3 · Ván 2" }).click();
    await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Mở draft ván 2"}).click();
    await page.getByRole("dialog",{name:"Tạo draft ván 2",exact:true}).getByRole("button", { name: "Mở draft ván 2", exact: true }).click();
    await expect(page).toHaveURL(/\/drafts\?draft=[\da-f-]+$/);
    await expect(page.getByText("Khóa Fearless · 10 tướng")).toBeVisible();
    const game2 = page.url();
    await page.getByRole("combobox", { name: "Trạng thái", exact: true }).selectOption("LOCKED");
    await expect(page.locator(".draft-catalog button:disabled")).toHaveCount(10);
    await expect(
      page.getByRole("button", { name: "Khóa ván 1 · Xanh " + data.catalog[0].name, exact: true }),
    ).toBeDisabled();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("fearless-game2.png"), fullPage: true });
    await page.goto(url + "?game=1");
    await page.getByText("Hiệu chỉnh lượt chọn thực tế", { exact: true }).click();
    await page.getByRole("combobox", { name: "Xanh 1", exact: true }).selectOption(ids[10]);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Lưu hiệu chỉnh" }).click();
    await expect(page.getByText(/Lịch sử thực chiến · Phiên bản 2/)).toBeVisible();
    await page.getByRole("link", { name: "Phiên bản lịch sử trước" }).click();
    await expect(page.getByRole("link", { name: "Mở lịch sử hiện tại" })).toBeVisible();
    await page.goto(game2);
    await expect(page.getByText(/Draft đã mất hiệu lực/)).toBeVisible();
  } finally {
    try {
      await removeLineupFixtures(db, owners);
    } finally {
      await db.$disconnect();
    }
  }
});
