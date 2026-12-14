"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
type Choice = {id:string;name:string;bestOf:number;mode:string;entries:{teamId:string;ownerId:string;name:string}[]};
export function NewPreparation({actorId,admin,tournaments,initial}: {actorId:string;admin:boolean;tournaments:Choice[];initial?:string}) {
  const router=useRouter(),[tournamentId,setTournamentId]=useState(initial??tournaments[0]?.id??"");
  const [homeChoice,setHome]=useState(""),[opponent,setOpponent]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const tournament=tournaments.find((t)=>t.id===tournamentId), homes=tournament?.entries.filter((e)=>admin||e.ownerId===actorId)??[];
  const home=homes.find((h)=>h.teamId===homeChoice)??homes[0];
  const opponents=tournament?.entries.filter((e)=>e.teamId!==home?.teamId)??[];
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setBusy(true);setError("");
    try {
      const res=await fetch("/api/v1/preparations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tournamentId,teamId:home?.teamId,opponentId:opponent})});
      const data=await res.json();
      if(!res.ok){setError(data.error?.message??"Không tạo được hồ sơ.");return;}
      router.push("/coach/preparations/"+data.id);
    }catch{setError("Không kết nối được máy chủ.");}finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="stack"><fieldset className="stack" disabled={busy}>
    <label>Giải đấu<select required value={tournamentId} onChange={(e)=>{setTournamentId(e.target.value);setHome("");setOpponent("");}}>
      {!tournaments.length&&<option value="">Chưa có giải</option>}{tournaments.map((t)=><option key={t.id} value={t.id}>{t.name} · BO{t.bestOf} · {t.mode}</option>)}</select></label>
    <label>Đội nhà đã đăng ký<select value={home?.teamId??""} onChange={(e)=>{setHome(e.target.value);setOpponent("");}}><option value="" disabled>Chọn đội</option>{homes.map((t)=><option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label>
    <label>Đội đối thủ đã đăng ký<select required value={opponent} onChange={(e)=>setOpponent(e.target.value)}><option value="" disabled>Chọn đội đối thủ</option>{opponents.map((t)=><option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label>
    <p className="muted">Chỉ hiển thị đăng ký sáu người theo phiên bản luật hiện tại.</p>
    <button disabled={busy||!home||!opponent}>{busy?"Đang tạo…":"Bắt đầu chuẩn bị trận"}</button>
  </fieldset><Link href={tournamentId?"/coach/tournaments/"+tournamentId:"/coach/tournaments"}>Đăng ký hoặc cập nhật sáu tuyển thủ →</Link>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
