"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { categories, type Source } from "@/engines/player/types";
import type { Role } from "@/config/player-analytics";

function useProfileAction(id: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(method: "POST" | "PATCH", data: object, destination?: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/players/" + id + "/profiles", {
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
      if (destination) router.replace(destination, { scroll: false });
      router.refresh();
    } catch {
      setError("Chưa thể lưu thay đổi. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return { submit, busy, error };
}
export function Recalculate({
  id,
  source,
  role,
  patch,
  limit,
}: {
  id: string;
  source: Source;
  role: Role;
  patch: string | null;
  limit: number;
}) {
  const action = useProfileAction(id);
  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const chosen = String(data.get("source"));
    void action.submit(
      "POST",
      { source: chosen, limit: Number(data.get("limit")), patch: String(data.get("patch")).trim() || null },
      "?" + new URLSearchParams({ source: chosen, role }).toString(),
    );
  }
  return (
    <form onSubmit={handle} className="analysis-filter">
      <label>
        Nguồn trận
        <select name="source" defaultValue={source}>
          <option value="RIOT">Riot · Solo/Duo</option>
          <option value="DEMO">DEMO · Dữ liệu mẫu</option>
        </select>
      </label>
      <label>
        Giới hạn trận
        <input name="limit" type="number" min={30} max={50} defaultValue={limit} required />
      </label>
      <label>
        Patch tùy chọn
        <input
          name="patch"
          placeholder="Tất cả"
          defaultValue={patch ?? ""}
          maxLength={7}
          pattern="[0-9]{1,3}[.][0-9]{1,3}"
        />
      </label>
      <button disabled={action.busy}>{action.busy ? "Đang tính…" : "Tính và lưu hồ sơ"}</button>
      {action.error && <p role="alert">{action.error}</p>}
    </form>
  );
}
export function CoachCategory({
  id,
  role,
  source,
  championId,
  current,
}: {
  id: string;
  role: Role;
  source: Source;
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
