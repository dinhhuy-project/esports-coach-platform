import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { hashPassword } from "./password";
import { assertAdmin, assertLiveAdmin, type Actor } from "./authorization";

export const accountInput = z.strictObject({ email: z.email().trim().toLowerCase().max(254), password: z.string().min(16).max(128), role: z.enum(["ADMIN", "USER"]) });
export const accountPatch = z.strictObject({ expectedRole: z.enum(["ADMIN", "USER"]), role: z.enum(["ADMIN", "USER"]), disabled: z.boolean(), password: z.string().min(16).max(128).optional() });
const fields = { id: true, email: true, role: true, disabled: true, createdAt: true, isDemo: true } as const;
export class AccountService {
  constructor(private db: PrismaClient) {}
  list(actor: Actor) { assertAdmin(actor); return this.db.user.findMany({ select: fields, orderBy: { email: "asc" } }); }
  async create(actor: Actor, input: z.infer<typeof accountInput>) {
    assertAdmin(actor); input = accountInput.parse(input);
    const passwordHash = await hashPassword(input.password);
    try { return await this.db.$transaction(async(tx)=>{
      await assertLiveAdmin(tx,actor);
      return tx.user.create({ data: { email: input.email, passwordHash, role: input.role }, select: fields });
    }); }
    catch (e) { if (e && typeof e === "object" && "code" in e && e.code === "P2002") throw new ApiError(409, "ACCOUNT_EXISTS", "Email đã có tài khoản."); throw e; }
  }
  async change(actor: Actor, id: string, input: z.infer<typeof accountPatch>) {
    assertAdmin(actor); input = accountPatch.parse(input);
    const passwordHash = input.password ? await hashPassword(input.password) : undefined;
    return this.db.$transaction(async (tx) => {
      // Serialize all privilege changes, including concurrent demotion of different Admins.
      await assertLiveAdmin(tx,actor);
      const account = await tx.user.findUnique({ where: { id } });
      if (!account || account.role !== input.expectedRole) throw new ApiError(409, "ACCOUNT_CHANGED", "Tài khoản đã thay đổi. Tải lại danh sách.");
      if (account.role === "ADMIN" && !account.disabled && (input.disabled || input.role !== "ADMIN") &&
          await tx.user.count({ where: { role: "ADMIN", disabled: false } }) <= 1) throw new ApiError(409, "LAST_ADMIN", "Phải giữ ít nhất một Admin đang hoạt động.");
      const saved = await tx.user.update({ where: { id }, data: { role: input.role, disabled: input.disabled, ...(passwordHash ? { passwordHash } : {}) }, select: fields });
      await tx.session.deleteMany({ where: { userId: id } });
      return saved;
    });
  }
}
