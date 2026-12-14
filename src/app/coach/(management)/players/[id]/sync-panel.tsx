"use client";
import {continueSync,SyncRequestError,transientSyncError,syncWaitMs} from "@/modules/sync/continuation";
import {matchWindow,boundedMatchWindow} from "@/config/match-window";
import { formatDateTime } from "@/lib/datetime";


import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { JobView } from "@/modules/sync/service";

const labels = { PENDING: "Chờ chạy lô tiếp", RUNNING: "Đang xử lý", PAUSED: "Tạm dừng",
  PARTIAL: "Hoàn tất một phần", COMPLETED: "Hoàn tất", FAILED: "Đồng bộ thất bại" };

export function SyncPanel({ playerId, latest: saved, queueId }: { playerId: string; latest: JobView | null; queueId: 420 | 440 }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [observed, setObserved] = useState<JobView | null>(null);
  const candidate = observed && (!saved || observed.updatedAt >= saved.updatedAt) ? observed : saved;
  const latest = candidate?.queueId === queueId ? candidate : null;
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [error, setError] = useState("");
  const [waiting,setWaiting]=useState<number|null>(null);
  const running = latest && ["PENDING", "RUNNING", "PAUSED"].includes(latest.status);
  async function submit(action: "start" | "run" | "retry") {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    const wait=(ms:number)=>new Promise<void>((resolve,reject)=>{
      const until=Date.now()+ms;
      let timer:ReturnType<typeof setTimeout>;
      const cleanup=()=>{clearTimeout(timer);request.signal.removeEventListener("abort",abort);setWaiting(null);};
      const abort=()=>{cleanup();reject(new DOMException("Aborted","AbortError"));};
      const tick=()=>{const remaining=until-Date.now();if(remaining<=0){cleanup();resolve();return;}
        setWaiting(Math.ceil(remaining/1000));timer=setTimeout(tick,Math.min(1000,remaining));};
      request.signal.addEventListener("abort",abort,{once:true});
      if(request.signal.aborted)abort();else tick();
    });
    const send=async(url:string,method:string,body?:object)=>{
      let response;
      try{response=await fetch(url,{method,signal:request.signal,headers:{"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});}
      catch(error){if(request.signal.aborted)throw error;throw new SyncRequestError("Chưa thể kết nối máy chủ.");}
      if(response.status===401){router.replace("/coach");throw new SyncRequestError("Phiên đăng nhập đã hết hạn.",401);}
      const retryHeader=response.headers.get("Retry-After");
      const retrySeconds=Number(retryHeader);
      const retryDelay=Number.isFinite(retrySeconds)?Math.max(0,retrySeconds*1000):Math.max(0,Date.parse(retryHeader??"")-Date.now())||0;
      let data;
      try{data=await response.json();}catch{throw new SyncRequestError("Phản hồi máy chủ chưa hợp lệ.",response.ok?503:response.status,"",retryDelay);}
      if(!response.ok)throw new SyncRequestError(data.error?.message??"Chưa thể đồng bộ.",response.status,data.error?.code,
        retryDelay);
      return data;
    };
    try {
      const job=await continueSync({current:action==="start"?null:latest,action,wait,onJob:setObserved,
       request:async(next,id)=>{
        const data=await send(next==="start"?"/api/v1/sync/jobs":"/api/v1/sync/jobs/"+id+(next==="read"?"":"/"+next),
          next==="read"?"GET":"POST",next==="read"?undefined:next==="start"?{playerId,count:matchWindow,queueId}:{});
        return data.job;
       }});
      if(job.status==="COMPLETED"||job.status==="PARTIAL"){
       for(let attempt=0;attempt<4;attempt++){
        try{
         await send("/api/v1/players/"+playerId+"/profiles","POST",
          {source:"RIOT",queueId:job.queueId,limit:boundedMatchWindow(job.requestedCount),patch:null});
         break;
        }catch(error){
         if(request.signal.aborted)throw error;
         if(!transientSyncError(error)||attempt===3){setError("Trận đã được lưu. Chưa thể cập nhật phân tích.");break;}
         await wait(Math.max(syncWaitMs,error.retryMs));
        }
       }
      }
      router.refresh();
    } catch(error) {
      if (!request.signal.aborted) setError(error instanceof Error?error.message:"Chưa thể kết nối. Tiến độ đã được lưu.");
    } finally {
      controller.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return <section className="panel stack" aria-busy={busy}><h2>Đồng bộ Riot</h2>
    {latest && <div aria-live="polite"><strong>{labels[latest.status]}</strong> · Queue {latest.queueId}
      <p>Đã xử lý {latest.processed} / {latest.total ?? "chưa lấy danh sách"} trận · Đã lưu {latest.stored}</p>
      {(latest.skipped > 0 || latest.missingDetails > 0 || latest.missingTimelines > 0) &&
        <p>Bỏ qua {latest.skipped} · Thiếu chi tiết {latest.missingDetails} · Thiếu timeline {latest.missingTimelines}</p>}
      {!busy && (latest.errorCode==="WINDOW_CHANGED" ? <p>Tạo lần đồng bộ mới để lấy tối đa {matchWindow} trận.</p> : latest.errorCode && <p>Mã đồng bộ · {latest.errorCode}</p>)}
      {!busy && latest.retryAt && <p>Có thể thử lại từ {formatDateTime(latest.retryAt)}.</p>}
      {!busy && latest.status === "RUNNING" && latest.leaseUntil && <p>Có thể tiếp tục lô bị gián đoạn từ {formatDateTime(latest.leaseUntil)}.</p>}
    </div>}
    {!latest && <p className="muted">Chưa đồng bộ {queueId === 420 ? "Solo/Duo" : "Linh hoạt"}.</p>}
    {!running && <><p className="muted">Đồng bộ {matchWindow} trận gần nhất.</p>
      <button disabled={busy} onClick={() => submit("start")}>Đồng bộ lịch sử Riot</button></>}
    {running && <button disabled={busy} onClick={() => submit("run")}>Chạy lô tiếp theo</button>}
    {latest?.status === "FAILED" && latest.errorCode!=="WINDOW_CHANGED" && <button disabled={busy} onClick={() => submit("retry")}>Thử lại từ điểm đã lưu</button>}
    {busy && <p role="status">{waiting!==null?"Đang chờ "+waiting+" giây · Tự động tiếp tục từ tiến độ đã lưu…":"Đang đồng bộ · Vui lòng đợi…"}</p>}{error && <p role="alert">{error}</p>}
  </section>;
}
