import { expect, it } from "vitest";
import { testDatabaseUrl } from "../database";

it("requires a dedicated test password", () => {
  expect(() => testDatabaseUrl("")).toThrow("TEST_POSTGRES_PASSWORD");
});

it("keeps the local test target fixed for passwords containing URL delimiters", () => {
  const password = "example/@?#%2F";
  const url = new URL(testDatabaseUrl(password));

  expect(url.host).toBe("127.0.0.1:55433");
  expect(url.pathname).toBe("/esports_coach_test");
  expect(url.username).toBe("coach_test");
  expect(decodeURIComponent(url.password)).toBe(password);
});
