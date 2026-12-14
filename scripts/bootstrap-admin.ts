import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedInput } from "../src/modules/auth/validation";
import { hashPassword, verifyPassword } from "../src/modules/auth/password";

// Operator-only bootstrap. Never promote/overwrite a pre-existing USER silently.
const parsed = seedInput.safeParse({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
if (!parsed.success || !process.env.DATABASE_URL) throw new Error("Set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD (16–128 characters) in the operator environment.");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
async function main() {
  if (!parsed.success) return;
  const { email, password } = parsed.data, passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(63910821)`;
    const existing = await tx.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== "ADMIN" || existing.disabled || !await verifyPassword(password, existing.passwordHash)) throw new Error("Existing account conflicts with bootstrap.");
      return;
    }
    if (await tx.user.count({ where: { role: "ADMIN", disabled: false } })) throw new Error("An Admin already exists; use account management.");
    await tx.user.create({ data: { email, passwordHash, role: "ADMIN" } });
  });
  console.info("Admin account ready. Credentials were not printed.");
}
main().catch(() => { console.error("Admin bootstrap failed; verify migration, credentials and existing Admin accounts."); process.exitCode = 1; }).finally(() => db.$disconnect());
