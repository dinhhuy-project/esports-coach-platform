import { api, json, readMutation } from "@/lib/api";
import { cookieName, cookieOptions, login } from "@/modules/auth/session";
import { loginInput } from "@/modules/auth/validation";

export function POST(request: Request) {
  return api(async () => {
    const session = await login(await readMutation(request, loginInput));
    const response = json({ authenticated: true });
    response.cookies.set(cookieName, session.token, { ...cookieOptions, expires: session.expiresAt });
    return response;
  });
}
