import type { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword, verifyPassword } from "../src/modules/auth/password";
import { seedInput } from "../src/modules/auth/validation";

export async function seedDemo(db: PrismaClient, emailInput?: string, passwordInput?: string) {
  const parsed = seedInput.safeParse({ email: emailInput, password: passwordInput });
  if (!parsed.success) throw new Error("Thiếu email DEMO hợp lệ hoặc mật khẩu DEMO dài 16–128 ký tự.");
  const { email, password } = parsed.data;
  const passwordHash = await hashPassword(password);

  return db.$transaction(async (tx) => {
    // The same seed can run concurrently without claiming or changing another account.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
    let user = await tx.user.findUnique({ where: { email } });
    if (user) {
      if (!user.isDemo || !await verifyPassword(password, user.passwordHash)) {
        throw new Error("Thông tin seed xung đột với tài khoản hiện có.");
      }
    } else {
      user = await tx.user.create({ data: { email, passwordHash, isDemo: true } });
    }
    const existing = await tx.team.findFirst({ where: { ownerId: user.id, kind: "HOME" } });
    const team = existing ?? await tx.team.create({
      data: { ownerId: user.id, kind: "HOME", name: "Đội nhà DEMO", region: "VN" },
    });
    return { coachId: user.id, teamId: team.id };
  });
}
