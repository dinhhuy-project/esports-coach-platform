import { CreationDialog } from "../creation-dialog";
import { formatDateTime } from "@/lib/datetime";
import { Directory } from "../directory";
import { getDb } from "@/lib/db";
import { tournamentRules } from "@/modules/tournaments/contracts";
import { pageCoach } from "../access";
import { NewPreparation } from "./new-preparation";
export default async function Preparations({searchParams}:PageProps<"/coach/preparations">) {
  const actor=await pageCoach(),owner=actor.id,query=await searchParams;
  const [tournaments,history]=await Promise.all([getDb().tournament.findMany({include:{entries:{include:{team:{select:{name:true,coachId:true}}}}},orderBy:{createdAt:"desc"}}),getDb().matchupPreparation.findMany({
    where:actor.role==="ADMIN"?{}:{home:{coachId:owner}},orderBy:[{createdAt:"desc"},{id:"asc"}],take:50,
    select:{id:true,createdAt:true,selectedId:true,tournamentId:true,home:{select:{name:true}},opponent:{select:{name:true}}}})]);
  const choices=tournaments.map((t)=>{const rules=tournamentRules.parse(t.rules);return {id:t.id,name:t.name,bestOf:rules.bestOf,mode:rules.draftMode,
    entries:t.entries.filter((e)=>e.ruleVersion===t.revision).map((e)=>({teamId:e.teamId,ownerId:e.team.coachId??"",name:e.team.name}))};});
  return <div className="stack"><header className="creation-page-heading"><div><h1>Chuẩn bị trận</h1><p>Chọn cặp đấu để theo dõi dữ liệu, scouting, đội hình, chiến thuật và bản chuẩn bị cuối.</p></div><CreationDialog title="Tạo hồ sơ chuẩn bị"><NewPreparation actorId={owner} admin={actor.role==="ADMIN"} tournaments={choices} initial={typeof query.tournament==="string"?query.tournament:undefined}/></CreationDialog></header>
    <section className="panel"><h2>Tiếp tục hồ sơ đã tạo</h2><p className="muted">Tối đa 50 hồ sơ gần nhất</p>
      <Directory label="hồ sơ chuẩn bị" empty="Chưa có hồ sơ chuẩn bị." entries={history.map((p)=>({
        id:p.id,title:p.home.name+" gặp "+(p.opponent?.name??"đối thủ chưa chọn"),
        subtitle:formatDateTime(p.createdAt),badge:!p.tournamentId?"Hồ sơ lịch sử":p.selectedId?"Đã chốt đội hình":"Đang chuẩn bị",
        tone:p.selectedId?"home":"neutral",href:"/coach/preparations/"+p.id,
      }))} /></section></div>;
}
