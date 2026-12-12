import { expect, it } from "vitest";
import { formatDateTime } from "@/lib/datetime";
it("formats Vietnam time with hour/minute then day/month/year on server and client", () => {
  expect(formatDateTime("2026-12-12T17:05:00.000Z")).toBe("00:05 13/12/2026");
  expect(formatDateTime(new Date("2026-01-01T00:09:00Z"))).toBe("07:09 01/01/2026");
  expect(formatDateTime(null)).toBe("—");
  expect(formatDateTime("invalid")).toBe("—");
});
