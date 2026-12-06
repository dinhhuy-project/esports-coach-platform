// All test entry points use the disposable Compose service, regardless of DATABASE_URL.
export function testDatabaseUrl(password = process.env.TEST_POSTGRES_PASSWORD) {
  if (!password) throw new Error("Set TEST_POSTGRES_PASSWORD via npm run env:init.");
  return `postgresql://coach_test:${encodeURIComponent(password)}@127.0.0.1:55433/esports_coach_test`;
}
