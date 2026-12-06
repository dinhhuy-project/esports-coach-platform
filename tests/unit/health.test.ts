import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/health/route";

const query = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ getDb: () => ({ $queryRaw: query }) }));
afterEach(() => vi.resetAllMocks());

it("reports readiness after a successful database probe", async () => {
  query.mockResolvedValueOnce([{ value: 1 }]);
  const response = await GET();

  expect(query).toHaveBeenCalledOnce();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ status: "ready" });
});

it("returns an uncached 503 and keeps driver diagnostics private", async () => {
  query.mockRejectedValueOnce(new Error("private driver diagnostics"));
  const response = await GET();

  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    error: { code: "DATABASE_UNAVAILABLE", message: "Chưa thể kết nối cơ sở dữ liệu." },
    requestId: expect.stringMatching(/^[a-f0-9-]{36}$/),
  });
});
