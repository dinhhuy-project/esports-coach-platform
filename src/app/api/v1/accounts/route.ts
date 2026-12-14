import type { NextRequest } from "next/server";
import { api, json, readMutation } from "@/lib/api";
import { getDb } from "@/lib/db";
import { requireCoach } from "@/modules/auth/session";
import { AccountService, accountInput } from "@/modules/auth/accounts";
export function GET(request: NextRequest) { return api(async () => json({ accounts: await new AccountService(getDb()).list(await requireCoach(request)) })); }
export function POST(request: NextRequest) { return api(async () => {
  const actor = await requireCoach(request);
  return json(await new AccountService(getDb()).create(actor, await readMutation(request, accountInput)), 201);
}); }
