import config from "./prisma.config";
import { testDatabaseUrl } from "./tests/database";

const testConfig = { ...config, datasource: { url: testDatabaseUrl() } };

export default testConfig;
