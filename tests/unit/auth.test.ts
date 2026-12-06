import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/modules/auth/password";
import { loginInput, seedInput } from "@/modules/auth/validation";
import { api, apiErrorSchema, readMutation } from "@/lib/api";

it("normalizes email only and rejects extra fields and weak seed credentials", () => {
  const input = { email: " Coach@Example.Test ", password: " a password with spaces " };
  expect(loginInput.parse(input)).toEqual({ email: "coach@example.test", password: input.password });
  expect(loginInput.safeParse({ ...input, ownerId: randomUUID() }).success).toBe(false);
  expect(seedInput.safeParse({ ...input, password: "short" }).success).toBe(false);
});

it("salts each password independently and rejects missing or malformed hashes", async () => {
  const password = randomUUID();
  const hash = await hashPassword(password);
  expect(hash === await hashPassword(password)).toBe(false);
  expect(await verifyPassword(password, hash)).toBe(true);
  expect(await verifyPassword("different", hash)).toBe(false);
  expect(await verifyPassword(password)).toBe(false);
  expect(await verifyPassword(password, "damaged")).toBe(false);
});

it.each([
  ["https://other.test", "application/json", "{}", 403],
  ["http://localhost", "text/plain", "{}", 415],
  ["http://localhost", "application/json", "{", 400],
  ["http://localhost", "application/json", "x".repeat(4097), 413],
  ["http://localhost", "application/json", "{}", 422],
])("validates mutation input (case %#)", async (origin, contentType, body, status) => {
  const request = new Request("http://localhost/auth", {
    method: "POST", headers: { origin, "content-type": contentType }, body,
  });
  const response = await api(async () => Response.json(await readMutation(request, loginInput)));
  expect(response.status).toBe(status);
  expect(apiErrorSchema.safeParse(await response.json()).success).toBe(true);
});

it("sanitizes unexpected server errors", async () => {
  const response = await api(async () => { throw new Error("driver-private"); });
  expect(response.status).toBe(500);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).not.toContain("driver-private");
});
