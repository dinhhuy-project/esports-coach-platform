"use client";
import { useState, type FormEvent } from "react";
import {matchWindow} from "@/config/match-window";
import { useRouter } from "next/navigation";
import { CreationDialog, closeCreationDialog } from "../../../creation-dialog";
type Prep = { id: string; name: string; linked: string | null };
export function ScoutingActions({
  opponentId,
  reportId,
  preparations,
  prep,
  source,
  patch,
  limit,
}: {
  opponentId: string;
  reportId: string | null;
  preparations: Prep[];
  prep: string | null;
  source: string;
  patch: string | null;
  limit: number;
}) {
  const router = useRouter();
  const [attachError,setAttachError]=useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>, attach: boolean) {
    event.preventDefault();
    const form=event.currentTarget;
    setAttachError(attach);
    const data = new FormData(form),
      selected = attach ? String(data.get("preparation")) : prep;
    setError("");
    setBusy(true);
    try {
      const url = attach
        ? "/api/v1/preparations/" + selected + "/scouting"
        : "/api/v1/opponents/" + opponentId + "/scout";
      const body = attach
        ? { reportId }
        : { ...(prep ? {preparationId:prep} : {}), source: data.get("source"), patch: data.get("patch") || null, limit: Number(data.get("limit")) };
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        router.replace("/coach");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setError(result.error.message);
        return;
      }
      if(!attach) closeCreationDialog(form);
      const query = new URLSearchParams({ report: attach ? reportId! : result.id });
      if (selected) query.set("prep", selected);
      router.push("?" + query.toString(), { scroll: false });
      router.refresh();
    } catch {
      setError("Chưa thể kết nối với máy chủ.");
    } finally {
      setBusy(false);
    }
  }
  const available = preparations.filter((p) => !p.linked);
  return (
    <>
      <CreationDialog title="Tạo báo cáo"><form className="filters" onSubmit={(e) => submit(e, false)}>
        <label>
          Nguồn dữ liệu
          <select name="source" defaultValue={source}>
            <option value="RIOT">Riot</option>
            <option>DEMO</option>
          </select>
        </label>
        <label>
          Patch
          <input
            name="patch"
            defaultValue={patch ?? ""}
            placeholder="Tất cả"
            pattern="[0-9]{1,3}[.][0-9]{1,3}"
          />
        </label>
        <label>
          Giới hạn trận mỗi mẫu
          <input name="limit" type="number" min={1} max={matchWindow} defaultValue={Math.min(limit,matchWindow)} required />
        </label>
        <button disabled={busy}>{busy?"Đang tạo…":"Tạo báo cáo"}</button>
      </form>{error&&!attachError&&<p role="alert">{error}</p>}</CreationDialog>
      {reportId && (
        <section className="panel">
          <h2>Lưu vào hồ sơ chuẩn bị</h2>
          {preparations
            .filter((p) => p.linked === reportId)
            .map((p) => (
              <p key={p.id}>Đã chốt báo cáo · {p.name}</p>
            ))}
          {available.length > 0 ? (
            <form className="filters" onSubmit={(e) => submit(e, true)}>
              <label>
                Hồ sơ đối đầu
                <select
                  required
                  name="preparation"
                  defaultValue={available.find((p) => p.id === prep)?.id ?? ""}
                >
                  <option value="" disabled>
                    Chọn hồ sơ
                  </option>
                  {available.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button disabled={busy}>Chốt bản đang xem</button>
            </form>
          ) : (
            <p className="muted">
              Để chốt thêm báo cáo, hãy tạo hồ sơ chuẩn bị có đối thủ này trong trang đội hình của đội nhà.
            </p>
          )}
        </section>
      )}
      {busy && <p role="status">Đang xử lý…</p>}
      {error && attachError && <p role="alert">{error}</p>}
    </>
  );
}
