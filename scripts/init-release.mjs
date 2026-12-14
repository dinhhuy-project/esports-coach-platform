import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
const content = `RELEASE_ADMIN_PASSWORD=${randomBytes(32).toString("hex")}
RELEASE_DB_PASSWORD=${randomBytes(32).toString("hex")}
DEMO_EMAIL=defense@example.test
DEMO_PASSWORD=${randomBytes(24).toString("hex")}
RIOT_API_KEY=
`;
try {
  await writeFile(new URL("../.env.release", import.meta.url), content, {flag:"wx", mode:0o600});
  console.info("Created .env.release for the isolated local release stack. Credentials stay in that file.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.info("Existing .env.release preserved.");
}
