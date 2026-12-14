"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { evidenceDigest } from "@/lib/evidence-digest";
import { sharedReportSchema } from "@/engines/lineup/shared-snapshot";
import type { PreparationView } from "@/modules/lineups/service";
import Image from "next/image";
import { LanePicker, FlexPlayerIdentity } from "./lane-picker";
import { useMemo, useState } from "react";
import { sharedMatchReport } from "@/engines/lineup/shared-report";
import { SharedReport } from "./shared-report";
import type { FlexContext, FlexAssignment } from "@/engines/lineup/flex-types";
import { formatDateTime } from "@/lib/datetime";
import { roles as laneRoles } from "@/config/player-analytics";

export function FlexMatrix({ ctx, prep = null }: { ctx: FlexContext; prep?: PreparationView | null }) {
  const router = useRouter(), frozen = prep?.confirmation?.basis === "FLEX" ? prep.confirmation : null;
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [note, setNote] = useState(""), [ack, setAck] = useState(false);
  const [slots, setSlots] = useState<FlexAssignment[]>(() => frozen ? laneRoles.map(role => ({ role, id: frozen.option.starters[role] })) : []);
  const [exactRoles, setExactRoles] = useState(frozen?.flexEvidence?.exactRoles ?? false);
  const [analysis, setAnalysis] = useState<FlexAssignment[] | null>(null);
  const changeSlots = (next: FlexAssignment[]) => { setSlots(next); setAnalysis(null); setAck(false); setNote(""); setError(""); };
  const report = useMemo(() => frozen?.flexEvidence ?? (analysis ? sharedMatchReport(ctx, analysis, exactRoles) : null), [ctx, analysis, exactRoles, frozen]);
  const bench = ctx.members.find(m => !slots.some(p => p.id === m.id));
  async function confirm() {
    if (!prep || !report || !analysis || analysis.length !== 5) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/v1/preparations/" + prep.id + "/lineups/flex/confirm", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedRevision: prep.revision, source: ctx.source, patch: ctx.patch, asOf: ctx.asOf, exactRoles,
          assignments: analysis, evidenceDigest: await evidenceDigest(sharedReportSchema.parse(report)), ...(!report.games ? { coachNote: note.trim() } : {})
        })
      });
      const data = await response.json();
      if (response.status === 401) { router.replace("/coach"); return; }
      if (!response.ok) { setError(data.error?.message ?? "Chưa thể chốt đội hình."); return; }
      router.refresh();
    } catch { setError("Chưa thể kết nối. Đội hình chưa được xác nhận."); } finally { setBusy(false); }
  }
  return <div className="stack flex-matrix">
    <section className="panel stack">
      <div className="row"><h2>Phối hợp nhóm Linh hoạt</h2><span className="position-badge">{ctx.source} · Queue 440</span></div>
      <p className="muted">Tổ hợp 2–5 đồng đội · Giao cửa sổ tối đa {ctx.limit} trận/người · Patch {ctx.patch ?? "tất cả"} · {formatDateTime(ctx.asOf)}</p>
      {frozen && <h3>Đội hình Flex đã xác nhận</h3>}
      <fieldset disabled={!!frozen || busy}>
        <div className="flex-lane-slots" role="group" aria-label="Năm vị trí đội hình Flex">
          {laneRoles.map(role => {
            const slot = slots.find(p => p.role === role), member = ctx.members.find(m => m.id === slot?.id);
            return <div key={role} className="flex-lane-slot" data-filled={!!member}>
              <Image src={"/positions/" + role + ".png"} alt="" width={36} height={36} />
              <span className="position-badge">{role}</span>
              {member ? <FlexPlayerIdentity member={member} /> : <strong className="muted">Chưa chọn cầu thủ</strong>}
              <LanePicker role={role} members={ctx.members} slots={slots} onChoose={id => {
                if (ctx.members.some(m => m.id === id && m.eligibleRoles.includes(role)) && !slots.some(p => p.id === id && p.role !== role))
                  changeSlots([...slots.filter(p => p.role !== role), { id, role }]);
              }} />
              {member && <button type="button" className="secondary-button" aria-label={"Bỏ chọn " + member.name + " khỏi " + role}
                onClick={() => changeSlots(slots.filter(p => p.role !== role))}>Bỏ chọn</button>}
            </div>;
          })}
        </div>
        <div className="row">
          <p role="status">Đã chọn {slots.length}/5 vị trí.</p>
          <button type="button" disabled={slots.length < 2} onClick={() => setAnalysis([...slots])}>Phân tích tổ hợp</button>
        </div>
        <label className="choices"><input type="checkbox" checked={exactRoles} onChange={e => { setExactRoles(e.target.checked); setAnalysis(null); setAck(false); setNote(""); setError(""); }} />Chỉ tính trận đúng các lane đã chọn</label>
      </fieldset>
      {!analysis && !frozen && <p>Chọn từ hai đến năm cầu thủ, sau đó bấm Phân tích tổ hợp để xem các trận chung.</p>}
    </section>
    {report && <SharedReport report={report} members={ctx.members} />}
    {error && <div className="panel"><p role="alert">{error}</p><button type="button" onClick={() => router.refresh()}>Tải lại dữ liệu</button></div>}
    {frozen && <section className="panel stack"><p>Dự bị · {ctx.members.find(m => m.id === frozen.option.bench)?.name}</p>
      <p>Đã lưu theo phân tích Flex · {formatDateTime(frozen.confirmedAt)}</p>
      {frozen.coachNote && <p>Quyết định HLV · {frozen.coachNote}</p>}
      <Link className="primary-button" href={"/coach/preparations/" + prep!.id + "/tactics"}>Tiếp tục chiến thuật bốn lớp →</Link>
    </section>}
    {!frozen && prep?.confirmation && <p>Hồ sơ đã chốt đội hình. Bản đã xác nhận được giữ nguyên; Flex tại đây chỉ để tham khảo.</p>}
    {!prep && <p>Mở từ hồ sơ chuẩn bị thuộc giải để chốt 5 người và 1 dự bị. <Link href="/coach/preparations">Mở chuẩn bị trận →</Link></p>}
    {!prep?.confirmation && prep?.tournament && report && report.players.length === 5 && analysis && <section className="panel stack">
      <h2>Chốt đội hình theo Flex</h2><p>5 người đánh chính đã chọn · Dự bị: <strong>{bench?.name}</strong></p>
      {!report.games && <><p>Chưa có trận chung của cả5 người. Chỉ chốt nếu HLV chủ động quyết định dựa trên bằng chứng khác.</p>
        <label className="choices"><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />Tôi xác nhận quyết định khi chưa có trận chung</label>
        <label>Lý do quyết định<textarea value={note} onChange={e => setNote(e.target.value)} minLength={10} maxLength={500} /></label></>}
      <button type="button" disabled={busy || !bench || (!report.games && (!ack || note.trim().length < 10))} onClick={confirm}>{busy ? "Đang chốt…" : "Xác nhận đội hình Flex"}</button>
    </section>}
  </div>;
}
