"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { closeCreationDialog } from "../creation-dialog";
import { tiers, type TournamentRules } from "@/modules/tournaments/contracts";

function useSave() {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function save(url: string, method: string, body: object, destination?: string, form?: HTMLFormElement) {
    setBusy(true); setError("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (response.status === 401) { router.replace("/coach"); return; }
      if (!response.ok) { setError(data.error?.message ?? "Không lưu được thay đổi."); return; }
      if(method==="POST") form?.reset();
      closeCreationDialog(form);
      if (destination) router.push(destination + (data.id ?? ""), { scroll: false });
      router.refresh();
    } catch { setError("Chưa kết nối được máy chủ."); }
    finally { setBusy(false); }
  }
  return { save, busy, error };
}
const bounds = tiers.flatMap((tier, i) => (i >= 7 ? ["I"] : ["IV", "III", "II", "I"]).map((division) => ({ tier, division })));
export function RulesSummary({ rules }: { rules: TournamentRules }) {
  return <div className="row"><span className="position-badge">BO{rules.bestOf} · {rules.draftMode === "STANDARD" ? "Standard" : "Fearless"}</span>
    <span>{rules.rankMode === "FREE" ? "Tự do · Không giới hạn rank" : `${rules.queueId === 420 ? "Solo/Duo" : "Linh hoạt"} · ${rules.minRank.tier} ${rules.minRank.division} → ${rules.maxRank.tier} ${rules.maxRank.division}`}</span></div>;
}
export function TournamentForm({ initial }: { initial?: { id: string; name: string; revision: number; rules: TournamentRules } }) {
  const action = useSave(), [rankMode, setRankMode] = useState(initial?.rules.rankMode ?? "FREE");
  const rank = (name: string, fallback: string) => <select name={name} defaultValue={fallback} disabled={rankMode === "FREE"}>{bounds.map((r) => <option key={r.tier+r.division} value={r.tier+":"+r.division}>{r.tier} {r.division}</option>)}</select>;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const f = new FormData(event.currentTarget);
    const bound = (key: string, fallback: string) => { const [tier, division] = String(f.get(key) ?? fallback).split(":"); return { tier, division }; };
    await action.save("/api/v1/tournaments"+(initial?"/"+initial.id:""), initial?"PATCH":"POST", {
      name: String(f.get("name")), ...(initial ? { expectedRevision: initial.revision } : {}),
      rules: { bestOf: Number(f.get("bestOf")), draftMode: f.get("draftMode"), rankMode, queueId: Number(f.get("queueId")), minRank: bound("minRank","IRON:IV"), maxRank: bound("maxRank","CHALLENGER:I") },
    }, initial ? undefined : "/coach/tournaments/", event.currentTarget);
  }
  return <form onSubmit={submit} className="stack"><fieldset disabled={action.busy} className="stack">
    <label>Tên giải<input name="name" required maxLength={120} defaultValue={initial?.name} /></label>
    <div className="columns"><label>Thể thức<select name="bestOf" defaultValue={initial?.rules.bestOf??3}>{[1,3,5].map((n)=><option key={n} value={n}>BO{n}</option>)}</select></label>
      <label>Quy tắc cấm/chọn<select name="draftMode" defaultValue={initial?.rules.draftMode??"STANDARD"}><option value="STANDARD">Standard</option><option value="FEARLESS">Fearless</option></select></label></div>
    <label>Giới hạn rank<select value={rankMode} onChange={(e)=>setRankMode(e.target.value as "FREE"|"BOUNDED")}><option value="FREE">Tự do</option><option value="BOUNDED">Theo khoảng rank</option></select></label>
    <div className={rankMode === "FREE" ? "hidden" : "stack"}>
    <label>Hàng chờ xét rank<select name="queueId" defaultValue={initial?.rules.queueId??420}><option value="420">Solo/Duo</option><option value="440">Linh hoạt</option></select></label>
    <div className="columns"><label>Rank tối thiểu{rank("minRank",initial?initial.rules.minRank.tier+":"+initial.rules.minRank.division:"IRON:IV")}</label>
      <label>Rank tối đa{rank("maxRank",initial?initial.rules.maxRank.tier+":"+initial.rules.maxRank.division:"CHALLENGER:I")}</label></div>
    </div>
    {initial&&<p className="muted">Đổi luật yêu cầu các đội đăng ký lại. Hồ sơ chuẩn bị đã tạo giữ nguyên luật và danh sách đã chốt.</p>}
    <button disabled={action.busy}>{action.busy?"Đang lưu…":initial?"Lưu quy tắc giải":"Tạo giải đấu"}</button>
  </fieldset>{action.error&&<p role="alert">{action.error}</p>}</form>;
}
export function RegistrationForm({ tournamentId, teams }: { tournamentId: string; teams: { id: string; name: string; revision: number; selected: string[]; members: { id: string; name: string; role: string; rank: string; reason: string|null }[] }[] }) {
  const action=useSave(),[teamId,setTeamId]=useState(teams[0]?.id??"");
  const team=teams.find((t)=>t.id===teamId);
  const [selection,setSelection]=useState<Record<string,string[]>>(Object.fromEntries(teams.map((t)=>[t.id,t.selected.filter((id)=>t.members.some((m)=>m.id===id))])));
  const selected=selection[teamId]??[];
  const eligibleCount=team?.members.filter(p=>!p.reason).length??0;
  const invalidSelection=selected.some(id=>Boolean(team?.members.find(p=>p.id===id)?.reason));
  const ready=selected.length===6&&!invalidSelection;
  return <form className="stack registration-form" onSubmit={e=>{
    e.preventDefault();
    if(team&&ready&&!action.busy) void action.save("/api/v1/tournaments/"+tournamentId+"/registration","PUT",{teamId,playerIds:selected,expectedRevision:team.revision});
  }}>
    <label>Đội đăng ký<select value={teamId} onChange={e=>setTeamId(e.target.value)} disabled={action.busy}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <div className="registration-summary" role="status">
      <div className="registration-summary-heading"><strong>Đã chọn {selected.length}/6 tuyển thủ</strong><span className={ready?"ready":""}>{ready?"Sẵn sàng đăng ký":invalidSelection?"Cần kiểm tra lại":"Chọn đội hình đăng ký"}</span></div>
      <progress className="registration-progress" value={selected.length} max={6} aria-label="Tiến độ chọn tuyển thủ" />
      <div className="registration-counts"><span>{eligibleCount} đủ điều kiện</span><span>{(team?.members.length??0)-eligibleCount} chưa đủ điều kiện</span></div>
    </div>
    {team&&eligibleCount<6&&<p className="registration-notice">Cần thêm {6-eligibleCount} tuyển thủ đủ điều kiện để chốt danh sách.</p>}
    <div className="registration-candidates" role="group" aria-label="Danh sách tuyển thủ đăng ký">
      {team?.members.map(p=>{
        const checked=selected.includes(p.id),ineligible=Boolean(p.reason),full=!checked&&!ineligible&&selected.length===6;
        const status=ineligible?"Không đủ điều kiện":checked?"Đã chọn":full?"Đã đủ 6 người":"Có thể chọn";
        const description=p.reason??(full?"Bỏ chọn một người để thay bằng tuyển thủ này.":checked?"Có trong danh sách đăng ký.":"Đáp ứng điều kiện của giải.");
        return <article key={p.id} className={"registration-player"+(ineligible?" is-ineligible":checked?" is-selected":full?" is-full":"")}>
          <div className="registration-player-top">
            <label className="registration-player-choice">
              <input type="checkbox" aria-label={"Chọn "+p.name} aria-describedby={"registration-reason-"+p.id} checked={checked} disabled={action.busy||(!checked&&(ineligible||full))}
                onChange={e=>setSelection({...selection,[teamId]:e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id)})} />
              <span className="registration-avatar" aria-hidden="true">{p.name.trim().charAt(0).toUpperCase()}</span>
              <span className="registration-player-name"><strong>{p.name}</strong><span>{p.role}</span></span>
            </label>
            <span className="registration-rank">{p.rank}</span>
          </div>
          <div className="registration-player-bottom">
            <span className={"registration-badge"+(ineligible?" is-blocked":checked?" is-picked":full?" is-limit":" is-eligible")}><span aria-hidden="true">{ineligible?"!":checked?"✓":full?"—":"✓"}</span><span>{status}</span></span>
            <a href={"/coach/players/"+p.id}>Hồ sơ Riot <span aria-hidden="true">→</span></a>
          </div>
          <p className="registration-reason" id={"registration-reason-"+p.id}>{description}{checked&&ineligible?" Bỏ chọn để thay bằng người đủ điều kiện.":""}</p>
        </article>;
      })}
    </div>
    {!teams.length&&<p>Tạo đội nhà và thêm tuyển thủ trước khi đăng ký giải.</p>}
    {team&&!team.members.length&&<p className="muted">Đội chưa có tuyển thủ. Thêm thành viên trước khi đăng ký.</p>}
    <div className="registration-footer">
      <p>{invalidSelection?"Bỏ chọn tuyển thủ không đủ điều kiện.":selected.length<6?"Chọn thêm "+(6-selected.length)+" tuyển thủ.":"Rank được kiểm tra và chốt khi lưu."}</p>
      <button disabled={action.busy||!ready}>{action.busy?"Đang chốt…":"Chốt danh sách sáu người"}</button>
    </div>
    {action.error&&<p role="alert">{action.error}</p>}
  </form>;
}
export function AccountForm({ account }: { account?: { id: string; email: string; role: "ADMIN"|"USER"; disabled: boolean } }) {
  const action=useSave();
  return <form className="stack" onSubmit={(event)=>{event.preventDefault();const f=new FormData(event.currentTarget);const password=String(f.get("password")??"");
    void action.save("/api/v1/accounts"+(account?"/"+account.id:""),account?"PATCH":"POST",{
      ...(account?{expectedRole:account.role,disabled:f.get("disabled")==="on"}:{email:f.get("email")}),role:f.get("role"),...(!account||password?{password}:{}),
    },undefined,event.currentTarget);}}><fieldset disabled={action.busy} className="stack">
    {!account&&<label>Email<input type="email" name="email" required maxLength={254}/></label>}
    <label>Vai trò<select name="role" defaultValue={account?.role??"USER"}><option value="USER">User · HLV</option><option value="ADMIN">Admin</option></select></label>
    <label>{account?"Mật khẩu mới (để trống nếu giữ nguyên)":"Mật khẩu"}<input type="password" name="password" autoComplete="new-password" required={!account} minLength={16} maxLength={128}/></label>
    {account&&<label><input type="checkbox" name="disabled" defaultChecked={account.disabled}/> Khóa tài khoản</label>}
    <button>{action.busy?"Đang lưu…":account?"Lưu tài khoản":"Tạo tài khoản"}</button>
  </fieldset>{action.error&&<p role="alert">{action.error}</p>}</form>;
}
