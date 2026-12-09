"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { roles } from "@/config/player-analytics";
import type { Edits } from "@/engines/tactics/types";

export function TacticalActions({
  id,
  revision,
  hasDraft,
  finalized,
  edits,
}: {
  id: string;
  revision: number;
  hasDraft: boolean;
  finalized: boolean;
  edits: Edits;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [pending, transition] = useTransition(),
    [error, setError] = useState("");
  async function send(action: "GENERATE" | "FINALIZE" | "EDIT", next?: Edits) {
    setBusy(true);
    setError("");
    try {
      const generate = action === "GENERATE";
      const response = await fetch("/api/v1/preparations/" + id + (generate ? "/generate" : "/tactics"), {
        method: generate ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          generate ? { expectedRevision: revision } : { expectedRevision: revision, action, edits: next },
        ),
      });
      if (!response.ok) throw Error((await response.json()).error.message);
      const saved = await response.json();
      if (action === "FINALIZE" && hasDraft)
        router.push("/coach/preparations/" + id + "/final/" + saved.revision);
      else transition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được kế hoạch.");
    } finally {
      setBusy(false);
    }
  }
  function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget),
      next: Edits = { roles: {} };
    const strategy = String(data.get("strategy") ?? "").trim();
    if (strategy) next.strategy = strategy;
    for (const role of roles) {
      const value = String(data.get(role) ?? "").trim();
      if (value) next.roles[role] = value;
    }
    void send("EDIT", next);
  }
  return (
    <section className="panel stack">
      {revision > 0 && !finalized && (
        <details>
          <summary>Chỉnh chỉ dẫn của HLV</summary>
          <form
            className="stack"
            onSubmit={edit}
            onChange={() => setDirty(true)}
            onReset={() => setDirty(false)}
          >
            <label>
              Chiến lược do HLV chọn
              <textarea name="strategy" maxLength={400} defaultValue={edits.strategy} />
            </label>
            {roles.map((r) => (
              <label key={r}>
                Chỉ dẫn HLV cho {r}
                <textarea name={r} maxLength={400} defaultValue={edits.roles[r]} />
              </label>
            ))}
            <button disabled={busy || pending || !dirty}>Lưu chỉnh sửa</button>
            {dirty && (
              <button type="reset" disabled={busy || pending}>
                Bỏ chỉnh sửa chưa lưu
              </button>
            )}
          </form>
        </details>
      )}
      <div className="row">
        {revision > 0 && !finalized && (
          <button disabled={busy || pending || dirty} onClick={() => send("FINALIZE")}>
            {hasDraft ? "Lưu bản chuẩn bị cuối cùng" : "Chốt chiến thuật đã lưu"}
          </button>
        )}
        <button disabled={busy || pending || dirty} onClick={() => send("GENERATE")}>
          {revision ? "Sinh bản mới từ bằng chứng" : "Sinh chiến thuật"}
        </button>
      </div>
      {revision > 0 && (
        <small>
          Bản sinh mới bắt đầu với đề xuất của hệ thống. Có thể mở lại các chỉnh sửa ở phiên bản trước.
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
