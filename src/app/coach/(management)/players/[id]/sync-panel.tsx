"use client";
import { formatDateTime } from "@/lib/datetime";


import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { JobView } from "@/modules/sync/service";

const labels = { PENDING: "Chờ chạy lô tiếp", RUNNING: "Đang xử lý", PAUSED: "Tạm dừng",
  PARTIAL: "Hoàn tất một phần", COMPLETED: "Hoàn tất", FAILED: "Đồng bộ thất bại" };

export function SyncPanel({ playerId, latest: saved, queueId }: { playerId: string; latest: JobView | null; queueId: 420 | 440 }) {
  const router = useRouter();
  const [count, setCount] = useState(50);
  const [busy, setBusy] = useState(false);
  const [observed, setObserved] = useState<JobView | null>(null);
  const latest = observed && (!saved || observed.updatedAt >= saved.updatedAt) ? observed : saved;
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [error, setError] = useState("");
  const running = latest && ["PENDING", "RUNNING", "PAUSED"].includes(latest.status);
  async function submit(action: "start" | "run" | "retry") {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    let route = action === "start" ? "/api/v1/sync/jobs" : "/api/v1/sync/jobs/" + latest!.id + "/" + action;
    let body = JSON.stringify(action === "start" ? { playerId, count, queueId } : {});
    try {
      // Each POST commits one bounded batch. Navigation stops dispatching the next one.
      for (let batch = 0; batch <= 50; batch++) {
        const response = await fetch(route, { method: "POST", signal: request.signal, headers: { "Content-Type": "application/json" }, body });
        if (response.status === 401) { router.replace("/coach"); return; }
        const data = await response.json();
        if (!response.ok) { setError(data.error.message); break; }
        const job: JobView = data.job;
        setObserved(job);
        if (job.status === "COMPLETED" || job.status === "PARTIAL") {
          const analysis = await fetch("/api/v1/players/" + playerId + "/profiles", {
            method: "POST", signal: request.signal, headers: { "Content-Type": "application/json" },
            body: JSON.stringify({source:"RIOT",queueId:job.queueId,limit:count,patch:null}),
          });
          if (!analysis.ok) setError("Trận đã được lưu. Chưa thể cập nhật phân tích, hãy đồng bộ lại để thử.");
        }
        if (job.status !== "PENDING") break;
        route = "/api/v1/sync/jobs/" + job.id + "/run";
        body = "{}";
      }
      router.refresh();
    } catch {
      if (!request.signal.aborted) setError("Chưa thể kết nối. Hãy tải lại tiến độ.");
    } finally {
      controller.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return <section className="panel stack"><h2>Đồng bộ Riot</h2>
    {latest && <div aria-live="polite"><strong>{labels[latest.status]}</strong> · Queue {latest.queueId}
      <p>Đã xử lý {latest.processed} / {latest.total ?? "chưa lấy danh sách"} trận · Đã lưu {latest.stored}</p>
      {(latest.skipped > 0 || latest.missingDetails > 0 || latest.missingTimelines > 0) &&
        <p>Bỏ qua {latest.skipped} · Thiếu chi tiết {latest.missingDetails} · Thiếu timeline {latest.missingTimelines}</p>}
      {latest.errorCode && <p>Mã đồng bộ · {latest.errorCode}</p>}
      {latest.retryAt && <p>Có thể thử lại từ {formatDateTime(latest.retryAt)}.</p>}
      {latest.status === "RUNNING" && latest.leaseUntil && <p>Có thể tiếp tục lô bị gián đoạn từ {formatDateTime(latest.leaseUntil)}.</p>}
    </div>}
    {!running && <><label>{queueId === 420 ? "Số trận Solo/Duo gần nhất" : "Số trận Flex gần nhất"}<select value={count} onChange={(e) => setCount(Number(e.target.value))}>
      {[30, 40, 50].map((n) => <option key={n}>{n}</option>)}</select></label>
      <button disabled={busy} onClick={() => submit("start")}>Đồng bộ lịch sử Riot</button></>}
    {running && <button disabled={busy} onClick={() => submit("run")}>Chạy lô tiếp theo</button>}
    {latest?.status === "FAILED" && <button disabled={busy} onClick={() => submit("retry")}>Thử lại từ điểm đã lưu</button>}
    {busy && <p role="status">Đang xử lý yêu cầu…</p>}{error && <p role="alert">{error}</p>}
  </section>;
}
