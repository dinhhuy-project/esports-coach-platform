"use client";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { categories, type Source, type RankedQueue } from "@/engines/player/types";
import type { Role } from "@/config/player-analytics";

function useProfileAction(id: string, resource = "profiles") {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(method: "POST" | "PATCH", data: object, destination?: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/players/" + id + "/" + resource, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.status === 401) {
        router.replace("/coach");
        return;
      }
      if (!response.ok) {
        setError((await response.json()).error.message);
        return;
      }
      startTransition(() => {
        if (destination) router.replace(destination, { scroll: false });
        router.refresh();
      });
    } catch {
      setError("Chưa thể lưu thay đổi. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return { submit, busy: busy || pending, error };
}
export function RefreshAccount({ id, label = "Cập nhật thông thạo từ Riot" }: { id: string; label?: string }) {
  const action = useProfileAction(id, "riot-profile");
  return <div><button disabled={action.busy} onClick={() => action.submit("POST", {})}>
    {action.busy ? "Đang cập nhật…" : label}
  </button>{action.error && <p role="alert">{action.error}</p>}</div>;
}
export function CoachCategory({
  id,
  role,
  source,
  queueId,
  championId,
  current,
}: {
  id: string;
  role: Role;
  source: Source;
  queueId: RankedQueue;
  championId: number;
  current: string | null;
}) {
  const action = useProfileAction(id);
  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    void action.submit("PATCH", {
      role,
      source,
      queueId,
      championId,
      category: data.get("category") || null,
      reason: data.get("reason"),
    });
  }
  return (
    <details>
      <summary>Điều chỉnh phân loại</summary>
      <form onSubmit={handle} className="fields">
        <label>
          Phân loại của HLV
          <select name="category" defaultValue={current ?? ""}>
            <option value="">Dùng kết quả tính</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Lý do
          <input name="reason" required maxLength={240} />
        </label>
        <button disabled={action.busy}>{action.busy ? "Đang lưu…" : "Lưu phân loại"}</button>
        {action.error && <p role="alert">{action.error}</p>}
      </form>
    </details>
  );
}
