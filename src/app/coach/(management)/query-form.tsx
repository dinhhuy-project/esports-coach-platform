"use client";
import { useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";

export function QueryForm({ children, className }: { children: ReactNode; className?: string }) {
  const router = useRouter(), pathname = usePathname();
  const [pending, startTransition] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === "string") query.append(key, value);
    });
    startTransition(() => router.push(pathname + "?" + query.toString(), { scroll: false }));
  }
  return <form method="get" onSubmit={submit} className={className} aria-busy={pending}>
    {children}
    {pending && <small role="status">Đang cập nhật bộ lọc…</small>}
  </form>;
}
