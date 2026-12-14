import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { verifyPassword } from "./password";
import type { loginInput } from "./validation";
import type { z } from "zod";

export const cookieName = "coach_session";
export const cookieOptions = {
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/",
} as const;
const sessionLifetime = 12 * 60 * 60 * 1000;
const publicCoach = { id: true, email: true, isDemo: true, role: true, disabled: true } as const;

const digest = (value: string) => createHash("sha256").update(value).digest();
const unauthorized = () => new ApiError(401, "UNAUTHENTICATED", "Vui lòng đăng nhập.");
const throttled = () => new ApiError(429, "LOGIN_LIMIT", "Vui lòng thử đăng nhập lại sau.");

async function reserveAttempt(email: string) {
  const bucketId = digest(email).readUInt16BE() % 4096;
  // The conflicting row stays locked through the limit check and increment.
  const count = await getDb().$executeRaw`
    INSERT INTO login_buckets (id, started_at, attempts) VALUES (${bucketId}, now(), 1)
    ON CONFLICT (id) DO UPDATE SET
      attempts = CASE WHEN login_buckets.started_at <= now() - interval '10 minutes'
                      THEN 1 ELSE login_buckets.attempts + 1 END,
      started_at = CASE WHEN login_buckets.started_at <= now() - interval '10 minutes'
                        THEN now() ELSE login_buckets.started_at END
    WHERE login_buckets.attempts < 10 OR login_buckets.started_at <= now() - interval '10 minutes'
  `;
  if (count === 0) throw throttled();
}

let activeChecks = 0;

export async function login({ email, password }: z.infer<typeof loginInput>) {
  if (activeChecks >= 4) throw throttled();
  activeChecks++;
  try {
    await reserveAttempt(email);
    const db = getDb();
    const coach = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, disabled: true } });
    if (!await verifyPassword(password, coach?.passwordHash) || !coach || coach.disabled) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
    }
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + sessionLifetime);
    await db.$transaction(async(tx)=>{
      const [current]=await tx.$queryRaw<{passwordHash:string;disabled:boolean}[]>`
        SELECT password_hash AS "passwordHash",disabled FROM users WHERE id=${coach.id}::uuid FOR UPDATE`;
      if(!current || current.disabled || current.passwordHash!==coach.passwordHash)
        throw new ApiError(401,"INVALID_CREDENTIALS","Email hoặc mật khẩu không đúng.");
      await tx.session.deleteMany({ where: { userId: coach.id, expiresAt: { lte: new Date() } } });
      await tx.session.create({ data: { userId: coach.id, expiresAt, tokenHash: digest(token).toString("hex") } });
    });
    return { token, expiresAt };
  } finally {
    activeChecks--;
  }
}

function tokenHash(token?: string) {
  return token && /^[\w-]{43}$/.test(token) ? digest(token).toString("hex") : undefined;
}

export async function currentCoach(token?: string) {
  const hash = tokenHash(token);
  if (!hash) return null;
  const session = await getDb().session.findFirst({
    where: { tokenHash: hash, expiresAt: { gt: new Date() }, user: { disabled: false } },
    select: { user: { select: publicCoach } },
  });
  return session?.user ?? null;
}

export async function requireCoach(request: NextRequest) {
  const coach = await currentCoach(request.cookies.get(cookieName)?.value);
  if (!coach) throw unauthorized();
  return coach;
}

export async function logout(request: NextRequest) {
  const hash = tokenHash(request.cookies.get(cookieName)?.value);
  if (!hash) throw unauthorized();
  const result = await getDb().session.deleteMany({ where: { tokenHash: hash, expiresAt: { gt: new Date() } } });
  if (!result.count) throw unauthorized();
}
