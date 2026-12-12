"use client";
import { useSyncExternalStore, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
const subscribe = () => () => {};
export function NewPreparation({ homeId, opponents }: { homeId: string; opponents: { id: string; name: string }[] }) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const opponentId = new FormData(e.currentTarget).get("opponent");
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/v1/preparations", {method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({teamId:homeId,opponentId})});
      if(res.status===401){router.replace("/coach");return;}
      const data = await res.json();
      if(!res.ok){setError(data.error.message);return;}
      router.push("/coach/preparations/"+data.id);
    } catch {setError("Chưa thể tạo hồ sơ. Hãy thử lại.");}
    finally {setBusy(false);}
  }
  return <form onSubmit={submit} className="stack"><label htmlFor="preparation-opponent">Đội đối thủ</label><select id="preparation-opponent" name="opponent" required defaultValue="" disabled={!ready || busy}>
    <option value="" disabled>Chọn đội đối thủ</option>{opponents.map((o)=><option key={o.id} value={o.id}>{o.name}</option>)}
    </select><button disabled={busy||!opponents.length}>{busy?"Đang tạo…":"Bắt đầu chuẩn bị trận"}</button>
    {error&&<p role="alert">{error}</p>}</form>;
}
