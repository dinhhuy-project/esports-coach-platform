import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { testDatabaseUrl } from "../database";

test.use({ trace: "off" });
test("creates a private VN sync, displays missing credentials, and isolates jobs and match history", async ({ page, playwright }) => {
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
    await expect(page.getByText("Chưa đồng bộ hạng.")).toBeVisible();
    await page.getByRole("button", { name: "Đồng bộ lịch sử Riot" }).click();
    await expect(page.getByText("Đồng bộ thất bại", { exact: true })).toBeVisible();
    await expect(page.getByText("Mã đồng bộ · RIOT_KEY_MISSING")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Thử lại từ điểm đã lưu" })).toBeVisible();
    const job = await db.syncJob.findFirstOrThrow({ where: { ownerId: owners[0], playerId: p.id } });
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
  } finally {
    await other.dispose();
    const where = { ownerId: { in: owners } };
    await db.$transaction([db.syncJob.deleteMany({ where }), db.player.deleteMany({ where }), db.team.deleteMany({ where }),
      db.user.deleteMany({ where: { id: { in: owners } } })]);
    await db.$disconnect();
  }
});
