import { fixtureTournament } from "../fixtures/tournament-db";
import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { seedScoutingDemo } from "../../prisma/scouting-demo";
import { seedLineupDemo } from "../../prisma/lineup-demo";
import { draftDemoChampions } from "../../prisma/fixtures/champions";
import { testDatabaseUrl } from "../database";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import type { DraftView } from "../../src/modules/drafts/service";

test.use({ trace: "off", actionTimeout: 10000 });
test("plays, reloads, assigns and confirms a Standard scenario on the studio board", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const owners: string[] = [],
    headers = { origin: "http://127.0.0.1:4173" };
  const post = (url: string, data: Record<string, unknown>) => page.request.post(url, { headers, data });
  try {
    const email = crypto.randomUUID() + "@example.test",
      password = crypto.randomUUID();
    const home = await seedDemo(db, email, password);
    owners.push(home.coachId);
    await seedLineupDemo(db, home.coachId, home.teamId);
    expect(
      (await post("/api/v1/drafts", { preparationId: crypto.randomUUID(), ownSide: "RED" })).status(),
    ).toBe(401);
    expect((await post("/api/v1/auth/login", { email, password })).status()).toBe(200);
    const { opponentId } = await seedScoutingDemo(db, home.coachId);
    const registration = await fixtureTournament(db,home.coachId,home.teamId,opponentId);
    await page.goto("/coach/preparations?tournament="+registration.tournamentId, {waitUntil:"domcontentloaded"});
    await page.getByRole("button",{name:"Tạo hồ sơ chuẩn bị",exact:true}).click();
    await page.getByRole("combobox", { name:"Đội đối thủ đã đăng ký", exact: true }).selectOption(opponentId);
    await expect(page.getByRole("combobox", { name:"Đội đối thủ đã đăng ký", exact: true })).toHaveValue(opponentId);
    await page.getByRole("button", { name: "Bắt đầu chuẩn bị trận" }).click();
    await expect(page.getByRole("heading", { name: "Dữ liệu tuyển thủ hai đội" })).toBeVisible();
    const prep = page.url().split("/").pop()!;
    await page.goto("/coach/preparations");
    await page.getByRole("searchbox", {name:"Tìm trong hồ sơ chuẩn bị",exact:true}).fill("doi nha");
    await page.screenshot({path:info.outputPath("preparation-directory.png"),fullPage:true});
    await page.getByRole("link", {name:"Đội nhà DEMO gặp Sông Hồng · DEMO M06",exact:true}).click();
    await expect(page).toHaveURL(new RegExp("/coach/preparations/"+prep+"$"));
    const playerData = page.locator("#player-data");
    const teamTabs = playerData.getByRole("navigation", { name: "Lọc cầu thủ theo đội" });
    await expect(playerData.getByText("An · DEMO", { exact: true })).toBeVisible();
    await expect(playerData.getByText("Sơn · DEMO", { exact: true })).toHaveCount(0);
    await teamTabs.getByRole("link", { name: "Sông Hồng · DEMO M06" }).click();
    await expect(playerData.getByText("Sơn · DEMO", { exact: true })).toBeVisible();
    await expect(playerData.getByText("An · DEMO", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(teamTabs.getByRole("link", { name: "Sông Hồng · DEMO M06" })).toHaveAttribute("aria-current", "page");
    await page.screenshot({ path: info.outputPath("preparation-team-tabs.png"), fullPage: true });
    await teamTabs.getByRole("link", { name: "Đội nhà DEMO" }).click();
    await expect(playerData.getByText("An · DEMO", { exact: true })).toBeVisible();
    const progress = page.getByRole("region",{name:"Tiến trình chuẩn bị trận"});
    await expect(progress.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(progress.locator('[aria-current="step"]')).toHaveAttribute("aria-label","Đồng bộ và phân tích");
    await progress.getByRole("button",{name:"Chọn đội hình",exact:true}).click();
    await expect(page.getByText("Chưa chốt đội hình", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Mở Draft Studio", exact: true })).toHaveCount(0);
    const api = "/api/v1/preparations/" + prep;
    expect((await post("/api/v1/drafts", { preparationId: prep, ownSide: "RED" })).status()).toBe(409);
    const report = await (
      await post("/api/v1/opponents/" + opponentId + "/scout", { source: "DEMO" })
    ).json();
    expect((await post(api + "/scouting", { reportId: report.id })).ok()).toBe(true);
    await post(api + "/lineups", { source: "DEMO", expectedRevision: 0 });
    const option = (await (await page.request.get(api)).json()).options[0];
    expect((await post("/api/v1/lineups/" + option.id + "/confirm", { expectedRevision: 1 })).status()).toBe(
      200,
    );
    await page.goto("/coach/preparations/" + prep + "/tactics");
    await page.getByRole("link", { name: "Mở Draft Studio" }).click();
    await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo draft Standard"}).click();
    await page.getByLabel("Bên đội nhà").selectOption("RED");
    await page.getByRole("dialog",{name:"Tạo draft Standard",exact:true}).getByRole("button", { name: "Tạo draft Standard", exact: true }).click();
    const title = (s: string) => page.getByRole("heading", { name: s, exact: true });
    await expect(title("Lượt 1/20 · Cấm · Xanh")).toBeVisible();
    const id = new URL(page.url()).searchParams.get("draft")!;
    const apiDraft = "/api/v1/drafts/" + id;
    const persisted: DraftView = await (await page.request.get(apiDraft)).json();
    const champion = (i: number) => persisted.catalog.find((c) => c.id === draftDemoChampions[i][0])!;
    const invalidTurn = await page.request.patch(apiDraft, {
      headers,
      data: {
        expectedRevision: 0,
        command: { type: "PLAY", action: { kind: "PICK", side: "RED", championId: champion(0).id } },
      },
    });
    expect(invalidTurn.status()).toBe(409);
    const injected = await page.request.patch(apiDraft, {
      headers,
      data: { expectedRevision: 0, command: { type: "CONFIRM", own: { TOP: 1 } } },
    });
    expect(injected.status()).toBe(422);
    const ban = () => page.getByRole("button", { name: "Cấm " + champion(0).name, exact: true });
    await page.getByLabel("Tìm tướng").fill("Không tìm thấy 123");
    await expect(page.getByText("Không có tướng khớp bộ lọc.")).toBeVisible();
    await page.getByLabel("Tìm tướng").fill(champion(0).name);
    await ban().click();
    await expect(title("Lượt 2/20 · Cấm · Đỏ")).toBeVisible();
    await page.getByRole("combobox", { name: "Trạng thái", exact: true }).selectOption("BAN");
    await expect(page.getByRole("button", { name: "Đã cấm · Xanh " + champion(0).name })).toBeDisabled();
    await page.getByRole("button", { name: "Hoàn tác lượt cuối" }).click();
    await expect(title("Lượt 1/20 · Cấm · Xanh")).toBeVisible();
    await page.getByRole("combobox", { name: "Trạng thái", exact: true }).selectOption("AVAILABLE");
    await page.getByLabel("Tìm tướng").fill("");
    const seq = "BB BR BB BR BB BR PB PR PR PB PB PR BR BB BR BB PR PB PB PR".split(" ");
    for (const [i, t] of seq.entries()) {
      const kind = t[0] === "B" ? "Cấm" : "Chọn",
        side = t[1] === "B" ? "Xanh" : "Đỏ";
      await expect(title("Lượt " + (i + 1) + "/20 · " + kind + " · " + side)).toBeVisible();
      if (i === 1 || i === 7) {
        await expect(title(i === 1 ? "Must-Ban" : "Smart Pick")).toBeVisible();
        await expect(page.locator(".advice-ranking li").first()).toBeVisible();
        await page.locator(".advice-ranking summary").first().click();
        await expect(page.getByText(/Kèo đối đầu · chưa có dữ liệu/).first()).toBeVisible();
        if (i === 7) {
          await page
            .getByRole("region", { name: "Phân tích draft" })
            .screenshot({ path: info.outputPath("smart-pick.png") });
          await page
            .getByRole("button", { name: /^Chọn gợi ý / })
            .first()
            .click();
          await expect(title("Lượt 9/20 · Chọn · Đỏ")).toBeVisible();
          await page.getByRole("button", { name: "Hoàn tác lượt cuối" }).click();
          await expect(title("Lượt 8/20 · Chọn · Đỏ")).toBeVisible();
        }
      }
      if (i === 10) {
        await page.reload();
        await expect(title("Lượt 11/20 · Chọn · Xanh")).toBeVisible();
        await page.setViewportSize({ width: 1280, height: 840 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await expect
          .poll(() =>
            page
              .locator(".draft-slots img")
              .evaluateAll(
                (images) =>
                  images.filter((i) => i instanceof HTMLImageElement && i.complete && i.naturalWidth > 0)
                    .length,
              ),
          )
          .toBe(10);
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(page.locator(".draft-catalog button").first()).toBeInViewport();
        await page.screenshot({ path: info.outputPath("draft-desktop.png"), fullPage: true });
      }
      await page.getByRole("button", { name: kind + " " + champion(i).name, exact: true }).click();
    }
    await expect(title("Đã đủ 20 lượt")).toBeVisible();
    await expect(page.getByRole("button", { name: "Chốt draft" })).toBeDisabled();
    for (const [i, role] of ["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"].entries()) {
      const select = page.getByRole("combobox", { name: "Đỏ " + role, exact: true });
      const value = String(champion([19, 16, 11, 8, 7][i]).id);
      await select.selectOption(value);
      await expect(select).toHaveValue(value);
    }
    await page.getByRole("button", { name: "Chốt draft" }).click();
    await expect(title("Draft đã chốt")).toBeVisible();
    await page.reload();
    await expect(title("Draft đã chốt")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("draft-mobile.png"), fullPage: true });
    await page.getByRole("link", { name: "Xem chiến thuật từ bản draft này" }).click();
    await expect(title("Tướng đã xác nhận theo vai trò")).toBeVisible();
    await page.getByRole("link", { name: "Phiên bản hiện tại" }).click();
    await page.getByRole("button", { name: "Lưu bản chuẩn bị cuối cùng" }).click();
    await expect(title("Bản chuẩn bị trước trận")).toBeVisible();
    await page.reload();
    await expect(page.locator(".final-turns li")).toHaveCount(20);
    const finalUrl = page.url();
    await page.goto("/coach/preparations/" + prep);
    await expect(page.getByText("Đã có bản chuẩn bị cuối", { exact: true })).toBeVisible();
    await expect(page.locator('.progress-track [aria-current="step"]')).toHaveAttribute("aria-label","Chốt bản chuẩn bị cuối");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath("preparation-workflow-mobile.png"),fullPage:true});
    await page.getByRole("link", { name: "Mở bản chuẩn bị cuối", exact: false }).click();
    await expect(page).toHaveURL(finalUrl);
    await expect(page.locator(".role-tasks article")).toHaveCount(5);
    await expect(page.getByText(/scouting-1.0.1/).last()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("final-mobile.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.screenshot({ path: info.outputPath("final-desktop.png"), fullPage: true });
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "In bản chuẩn bị", includeHidden: true })).toBeHidden();
    await expect(page.locator(".squad aside")).toBeHidden();
    expect(
      (await page.pdf({ format: "A4", path: info.outputPath("preparation.pdf") })).subarray(0, 5).toString(),
    ).toBe("%PDF-");
    await page.emulateMedia({ media: "screen" });
    await page.goto("/coach/preparations/" + prep + "/drafts?draft=" + id);
    await page.getByRole("button", { name: "Nhân bản" }).click();
    await expect(title("Đã đủ 20 lượt")).toBeVisible();
    expect(new URL(page.url()).searchParams.get("draft")).not.toBe(id);
    await page.getByRole("button", { name: "Đặt lại bàn draft" }).click();
    await page.getByRole("button", { name: "Xác nhận đặt lại" }).click();
    await expect(title("Lượt 1/20 · Cấm · Xanh")).toBeVisible();
    expect((await (await page.request.get(apiDraft)).json()).actions).toHaveLength(20);
  } finally {
    try {
      await removeLineupFixtures(db, owners);
    } finally {
      await db.$disconnect();
    }
  }
});
