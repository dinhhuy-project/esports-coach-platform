import {it,expect,vi} from "vitest";
import {continueSync,SyncRequestError} from "@/modules/sync/continuation";
import type {JobView} from "@/modules/sync/service";
const job=(extra:Partial<JobView>={}):JobView=>({id:"job",playerId:"player",status:"PENDING",requestedCount:20,queueId:420,
 total:20,processed:2,stored:2,skipped:0,missingDetails:0,missingTimelines:0,attempts:0,retryAt:null,leaseUntil:null,
 errorCode:null,updatedAt:"2026-12-14T00:00:00.000Z",catalogVersion:"1.2.3",...extra});
function harness(){
 let time=100000;
 const wait=vi.fn(async(ms:number)=>{time+=ms;});
 const onJob=vi.fn(),now=()=>time;
 return {wait,onJob,now};
}
it("waits at least10s, respects longer Riot waits, resumes the same job without retry/reset",async()=>{
 const h=harness(),request=vi.fn()
 .mockResolvedValueOnce(job())
 .mockResolvedValueOnce(job({status:"PAUSED",retryAt:new Date(130000).toISOString(),errorCode:"RATE_WAIT"}))
 .mockResolvedValueOnce(job({status:"PAUSED",retryAt:new Date(130000).toISOString()}))
 .mockResolvedValueOnce(job({status:"COMPLETED",processed:20}));
 expect((await continueSync({...h,current:null,action:"start",request})).processed).toBe(20);
 expect(h.wait).toHaveBeenCalledExactlyOnceWith(30000);
 expect(request.mock.calls).toEqual([["start",undefined],["run","job"],["read","job"],["run","job"]]);
});
it("uses10s minimum and supports paused legacy rows without retryAt",async()=>{
 for(const retryAt of [new Date(100001).toISOString(),null]){
  const h=harness(),request=vi.fn().mockResolvedValueOnce(job({status:"PAUSED",retryAt})).mockResolvedValueOnce(job({status:"COMPLETED"}));
  await continueSync({...h,current:job(),action:"run",request});
  expect(h.wait).toHaveBeenCalledExactlyOnceWith(10000);
 }
});
it("reconciles uncertain network writes and worker conflicts by GET, never recreates a known job",async()=>{
 for(const error of [new SyncRequestError("network"),new SyncRequestError("leased",409,"JOB_NOT_READY"),new SyncRequestError("lost",409,"LEASE_LOST")]){
  const h=harness(),request=vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(job({status:"RUNNING",leaseUntil:new Date(160000).toISOString()}))
    .mockResolvedValueOnce(job({status:"COMPLETED"}));
  await continueSync({...h,current:job(),action:"run",request});
  expect(request.mock.calls).toEqual([["run","job"],["read","job"],["read","job"]]);
  expect(h.wait.mock.calls.every(([ms])=>ms>=10000)).toBe(true);
 }
});
it("bounds transient failures, respects HTTP Retry-After and stops immediately on fatal responses",async()=>{
 for(const status of [0,429,503]){
  const h=harness(),request=vi.fn().mockRejectedValue(new SyncRequestError("transient",status,"",25000));
  await expect(continueSync({...h,current:job(),action:"run",request})).rejects.toThrow("transient");
  expect(request).toHaveBeenCalledTimes(4);expect(h.wait).toHaveBeenCalledTimes(3);
  expect(h.wait).toHaveBeenCalledWith(25000);
 }
 for(const status of [401,403,404,422]){
  const h=harness(),request=vi.fn().mockRejectedValue(new SyncRequestError("fatal",status));
  await expect(continueSync({...h,current:null,action:"start",request})).rejects.toThrow("fatal");
  expect(request).toHaveBeenCalledTimes(1);expect(h.wait).not.toHaveBeenCalled();
 }
});
it("keeps server terminal attempt budget and propagates navigation cancellation",async()=>{
 const h=harness(),request=vi.fn().mockResolvedValue(job({status:"FAILED",attempts:4,errorCode:"NETWORK_TIMEOUT"}));
 expect((await continueSync({...h,current:job(),action:"run",request})).status).toBe("FAILED");
 expect(request).toHaveBeenCalledTimes(1);
 const abort=new DOMException("cancelled","AbortError");
 await expect(continueSync({...h,current:job(),action:"run",request:vi.fn().mockResolvedValue(job({status:"PAUSED"})),
  wait:async()=>{throw abort;}})).rejects.toBe(abort);
});
