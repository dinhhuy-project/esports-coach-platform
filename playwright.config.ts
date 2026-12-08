import "dotenv/config";
import { defineConfig } from "@playwright/test";
import { testDatabaseUrl } from "./tests/database";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 4, // The shared production server admits four concurrent password checks.
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4173",
    url: baseURL,
    env: { DATABASE_URL: testDatabaseUrl(), RIOT_API_KEY: "" },
    reuseExistingServer: false,
  },
});
