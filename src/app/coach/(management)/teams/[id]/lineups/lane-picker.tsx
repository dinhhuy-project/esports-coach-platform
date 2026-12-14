"use client";
import {useState} from "react";
import type {Role} from "@/config/player-analytics";
import type {FlexContext,FlexAssignment} from "@/engines/lineup/flex-types";
import {CreationDialog} from "../../../creation-dialog";
import {AccountAvatar} from "../../../players/account-avatar";

type Member=FlexContext["members"][number];
export function FlexPlayerIdentity({member}:{member:Member}){
 return <>
  <AccountAvatar key={member.identity?.profileIconId??"missing"} iconId={member.identity?.profileIconId??null} level={member.identity?.summonerLevel??null}/>
  <strong>{member.name}</strong>
  <span className="flex-riot-id">{member.identity?member.identity.gameName+"#"+member.identity.tagLine:"Chưa có Riot ID"}</span>
 </>;
}
export function LanePicker({role,members,slots,onChoose}:{role:Role;members:Member[];slots:FlexAssignment[];onChoose:(id:string)=>void}){
 const [page,setPage]=useState(0);
 const candidates=members.filter(m=>m.eligibleRoles.includes(role));
 const pages=Math.max(1,Math.ceil(candidates.length/5)),current=Math.min(page,pages-1);
 return <div className="flex-lane-picker">
  <CreationDialog title={"Chọn cầu thủ · "+role} triggerLabel={"Chọn cầu thủ · "+role}>
   <p className="muted">Cầu thủ đã cấu hình vai trò {role} · {candidates.length} người</p>
   <div className="flex-picker-navigation">
    <button type="button" className="secondary-button" aria-label={"Trang cầu thủ trước · "+role} disabled={current===0} onClick={()=>setPage(current-1)}>‹</button>
    <span role="status">Trang {current+1}/{pages}</span>
    <button type="button" className="secondary-button" aria-label={"Trang cầu thủ tiếp · "+role} disabled={current===pages-1} onClick={()=>setPage(current+1)}>›</button>
   </div>
   {!candidates.length?<p>Chưa có cầu thủ được cấu hình cho vị trí này.</p>:
   <div className="flex-picker-candidates" role="group" aria-label={"Cầu thủ cho "+role}>
    {candidates.slice(current*5,current*5+5).map(m=>{
     const occupied=slots.find(p=>p.id===m.id),disabled=!!occupied&&occupied.role!==role;
     return <button type="button" key={m.id} className="flex-picker-player" disabled={disabled}
      aria-pressed={occupied?.role===role} aria-label={"Chọn "+m.name+" cho "+role}
      onClick={e=>{onChoose(m.id);e.currentTarget.closest("dialog")?.close();}}>
      <FlexPlayerIdentity member={m}/>
      <small>{disabled?"Đang ở "+occupied.role:occupied?"Đã chọn":"Chọn vào "+role}</small>
     </button>;
    })}
   </div>}
  </CreationDialog>
 </div>;
}
