import { expect, test } from "@playwright/test";

test("renders the Vietnamese home page and reaches the database probe", async ({ page }) => {
  const home = await page.goto("/");
  expect(home?.status()).toBe(200);
  expect(home?.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home?.headers()["x-frame-options"]).toBe("DENY");
  expect(home?.headers()["referrer-policy"]).toBe("same-origin");
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("heading", { level: 1, name: "Esports Coach Platform" })).toBeVisible();

  const probe = page.waitForResponse("**/api/v1/health");
  await page.getByRole("link", { name: "Kiểm tra kết nối cơ sở dữ liệu" }).click();
  const response = await probe;
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ready" });
});
