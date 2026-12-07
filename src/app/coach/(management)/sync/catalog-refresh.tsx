"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function CatalogRefresh() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const router = useRouter();
  return <><button disabled={pending} onClick={() => start(async () => {
    try {
      const response = await fetch("/api/v1/champions/refresh", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: "{}" });
      if (response.status === 401) { router.replace("/coach"); return; }
      const data = await response.json();
      setMessage(response.ok ? "Đã cập nhật " + data.count + " tướng." : data.error.message);
      router.refresh();
    } catch { setMessage("Chưa thể kết nối."); }
  })}>{pending ? "Đang tải…" : "Cập nhật danh mục tướng"}</button><p role="status">{message}</p></>;
}
