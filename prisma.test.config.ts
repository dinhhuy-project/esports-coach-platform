import config from "./prisma.config";
import { testDatabaseUrl } from "./tests/database";

const testConfig = {
  ...config,
  datasource: { url: testDatabaseUrl() },
  migrations: { ...config.migrations, seed: "jiti prisma/seed.ts --test-db" },
};

export default testConfig;
