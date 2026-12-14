"use client";
import {useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
export function TeamAssignment({accountId,currentTeamId,teams}:{accountId:string;currentTeamId:string|null;teams:{id:string;name:string;coachId:string|null}[]}){
 const router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const teamId=new FormData(e.currentTarget).get("teamId")||null;setBusy(true);setError("");setSaved(false);
  try{
   const res=await fetch("/api/v1/accounts/"+accountId+"/team",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({teamId,expectedTeamId:currentTeamId})}),data=await res.json();
   if(!res.ok){setError(data.error?.message??"Không gán được đội.");return;}
   setSaved(true);router.refresh();
  }catch{setError("Chưa thể kết nối máy chủ.");}finally{setBusy(false);}
 }
 return <form onSubmit={submit} aria-label="Gán đội"><fieldset disabled={busy}>
  <label>Đội được gán<select name="teamId" key={currentTeamId??"none"} defaultValue={currentTeamId??""}>
   <option value="">Chưa gán đội</option>{teams.filter(t=>!t.coachId||t.coachId===accountId).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
  </select></label><button>{busy?"Đang lưu…":"Lưu gán đội"}</button>
 </fieldset>{error&&<p role="alert">{error}</p>}{saved&&<p role="status">Đã cập nhật đội được gán.</p>}</form>;
}
