import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, json, readMutation } from "@/lib/api";
import { cookieName, cookieOptions, logout } from "@/modules/auth/session";

export function POST(request: NextRequest) {
  return api(async () => {
    await readMutation(request, z.strictObject({}));
    await logout(request);
    const response = json({ authenticated: false });
    response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
    return response;
  });
}
