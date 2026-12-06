"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function SessionForm({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = event.currentTarget;
    try {
      const fields = new FormData(form);
      const response = await fetch(signedIn ? "/api/v1/auth/logout" : "/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signedIn ? {} : { email: fields.get("email"), password: fields.get("password") }),
      });
      if (response.ok || (signedIn && response.status === 401)) {
        form.reset();
        router.refresh();
      } else {
        const body = await response.json();
        setError(body.error.message);
      }
    } catch {
      setError("Chưa thể kết nối. Vui lòng thử lại.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      {!signedIn && <>
        <label className="block">Email
          <input name="email" type="email" autoComplete="username" maxLength={254} required
            className="mt-1 block w-full rounded border border-slate-600 bg-slate-900 px-3 py-2" />
        </label>
        <label className="block">Mật khẩu
          <input name="password" type="password" autoComplete="current-password" maxLength={128} required
            className="mt-1 block w-full rounded border border-slate-600 bg-slate-900 px-3 py-2" />
        </label>
      </>}
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <button type="submit" disabled={pending}
        className="rounded bg-sky-300 px-4 py-2 font-medium text-slate-950 hover:bg-sky-200 disabled:opacity-60">
        {pending ? "Đang xử lý…" : signedIn ? "Đăng xuất" : "Đăng nhập"}
      </button>
    </form>
  );
}
