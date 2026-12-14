import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { testDatabaseUrl } from "../database";

// Browser traces would retain login bodies and session cookies.
test.use({ trace: "off" });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
const origin = "http://127.0.0.1:4173";
const headers = { origin };
const address = () => `browser-${randomUUID()}@example.test`;
const first = { email: address(), password: randomUUID() };
const second = { email: address(), password: randomUUID() };
let owner: Awaited<ReturnType<typeof seedDemo>>;
let other: typeof owner;

test.beforeAll(async () => {
  owner = await seedDemo(db, first.email, first.password);
  other = await seedDemo(db, second.email, second.password);
});

test.afterAll(async () => {
  const ids = [owner, other].filter(Boolean).map((item) => item.coachId);
  try {
    await db.$transaction([
      db.team.deleteMany({ where: { ownerId: { in: ids } } }),
      db.user.deleteMany({ where: { id: { in: ids } } }),
    ]);
  } finally {
    await db.$disconnect();
  }
});

const signIn = (request: APIRequestContext, data: typeof first) =>
  request.post("/api/v1/auth/login", { headers, data });

test("signs in via the Vietnamese UI, persists on reload and revokes the session on logout", async ({ page, context }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Không gian huấn luyện viên" }).click();
  await expect(page.getByRole("heading",{name:"Đăng nhập",exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath("login-desktop.png"),fullPage:true});
  await page.getByLabel("Email").fill(first.email);
  await page.getByLabel("Mật khẩu").fill(first.password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByText("Tài khoản DEMO")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Đội nhà DEMO")).toBeVisible();
  const cookie = (await context.cookies()).find((item) => item.name === "coach_session");
  expect(Boolean(cookie?.httpOnly && cookie.secure && cookie.sameSite === "Lax")).toBe(true);
  const tokenHash = createHash("sha256").update(cookie!.value).digest("hex");
  expect(await db.session.count({ where: { userId: owner.coachId, tokenHash } })).toBe(1);
  const response = await page.request.get("/api/v1/auth/session");
  expect(await response.json()).toEqual({ coach: { id: owner.coachId, email: first.email, isDemo: true, role: "USER", disabled: false } });
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  expect(await db.session.count({ where: { tokenHash } })).toBe(0);
  expect((await page.request.get("/api/v1/auth/session")).status()).toBe(401);
});

test("checks ownership for reads and writes and validates private input", async ({ request }) => {
  const path = `/api/v1/teams/${owner.teamId}`;
  const rename = { headers, data: { name: "Đội kiểm thử" } };
  expect((await request.get(path)).status()).toBe(401);
  expect((await request.patch(path, rename)).status()).toBe(401);
  const login = await signIn(request, second);
  expect(await login.json()).toEqual({ authenticated: true });
  expect((await request.get(path)).status()).toBe(200);
  const denied = await request.patch(path, rename);
  expect(denied.status()).toBe(404);
  const absent = await request.get(`/api/v1/teams/${randomUUID()}`);
  expect((await denied.json()).error).toEqual((await absent.json()).error);
  expect((await db.team.findUniqueOrThrow({ where: { id: owner.teamId } })).name).toBe("Đội nhà DEMO");
  const owned = `/api/v1/teams/${other.teamId}`;
  expect((await request.patch(owned, { headers: { origin: "https://other.test" }, data: rename.data })).status()).toBe(403);
  expect((await request.patch(owned, { headers, data: { name: "DEMO", ownerId: owner.coachId } })).status()).toBe(422);
  const updated = await request.patch(owned, rename);
  expect(updated.status()).toBe(200);
  expect(updated.headers()["cache-control"]).toBe("no-store");
  const expected = { team: { id: other.teamId, ...rename.data, kind: "HOME", region: "VN" } };
  expect(await updated.json()).toEqual(expected);
  expect(await (await request.get(owned)).json()).toEqual(expected);
});

test("rejects expired sessions and uses the same credential error for unknown accounts", async ({ request }) => {
  const wrong = await signIn(request, { ...first, password: randomUUID() });
  const unknown = await signIn(request, { ...first, email: address() });
  expect(wrong.status()).toBe(401);
  expect(unknown.status()).toBe(401);
  expect((await wrong.json()).error).toEqual((await unknown.json()).error);
  expect((await signIn(request, first)).status()).toBe(200);
  await db.session.updateMany({ where: { userId: owner.coachId }, data: { expiresAt: new Date(0) } });
  expect((await request.get("/api/v1/auth/session")).status()).toBe(401);
  expect((await request.get(`/api/v1/teams/${owner.teamId}`)).status()).toBe(401);
  expect((await request.patch(`/api/v1/teams/${owner.teamId}`, { headers, data: { name: "DEMO" } })).status()).toBe(401);
});

test("limits login attempts across requests and accepts credentials after the window expires", async ({ request }) => {
  const id = createHash("sha256").update(second.email).digest().readUInt16BE() % 4096;
  const data = { attempts: 9, startedAt: new Date() };
  await db.loginBucket.upsert({ where: { id }, create: { id, ...data }, update: data });
  const attempts = await Promise.all([signIn(request, second), signIn(request, second)]);
  expect(attempts.map((res) => res.status()).sort()).toEqual([200, 429]);
  await db.loginBucket.update({ where: { id }, data: { startedAt: new Date(0) } });
  expect((await signIn(request, second)).status()).toBe(200);
});
