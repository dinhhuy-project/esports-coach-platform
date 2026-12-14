import type {JobView} from "./service";

export const syncWaitMs=10000;
export class SyncRequestError extends Error {
 constructor(message:string,readonly status=0,readonly code="",readonly retryMs=0){super(message);}
}
export const transientSyncError=(error:unknown):error is SyncRequestError=>error instanceof SyncRequestError&&
 (error.status===0||error.status===429||error.status>=500);
export type SyncAction="start"|"run"|"retry"|"read";

// One browser controller, one persisted job. Do not reset server attempt budgets on auto-resume.
export async function continueSync(options:{
 current:JobView|null;action:SyncAction;
 request:(action:SyncAction,id?:string)=>Promise<JobView>;
 wait:(ms:number)=>Promise<void>;onJob:(job:JobView)=>void;now?:()=>number;
}){
 let job=options.current,action=options.action,failures=0;
 const now=options.now??Date.now;
 for(;;){
  try{
   const before=job?.processed;
   job=await options.request(action,job?.id);options.onJob(job);
   if(action!=="read"||job.processed!==before)failures=0;
  }catch(error){
   const conflict=error instanceof SyncRequestError&&error.status===409&&["JOB_NOT_READY","LEASE_LOST"].includes(error.code)&&job;
   if(!conflict&&(!transientSyncError(error)||++failures>=4))throw error;
   await options.wait(Math.max(syncWaitMs,error instanceof SyncRequestError?error.retryMs:0));
   action=job?"read":"start";continue;
  }
  if(["COMPLETED","PARTIAL","FAILED"].includes(job.status))return job;
  if(job.status==="PAUSED"){
   if(!job.retryAt){await options.wait(syncWaitMs);action="run";continue;}
   const due=Date.parse(job.retryAt);
   if(due>now()){
    await options.wait(Math.max(syncWaitMs,due-now()));action="read";continue;
   }
  }
  if(job.status==="RUNNING"&&job.leaseUntil&&Date.parse(job.leaseUntil)>now()){
   await options.wait(syncWaitMs);action="read";continue;
  }
  action="run";
 }
}
