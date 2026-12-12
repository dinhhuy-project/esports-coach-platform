import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { Directory } from "../directory";
import { getDb } from "@/lib/db";
import { listTeams } from "@/modules/teams/ownership";
import { pageCoach } from "../access";
import { NewPreparation } from "./new-preparation";
export default async function Preparations() {
  const owner=(await pageCoach()).id;
  const [teams,history]=await Promise.all([listTeams(owner),getDb().matchupPreparation.findMany({
    where:{ownerId:owner},orderBy:[{createdAt:"desc"},{id:"desc"}],take:50,
    select:{id:true,createdAt:true,selectedId:true,home:{select:{name:true}},opponent:{select:{name:true}}}})]);
  const home=teams.find((t)=>t.kind==="HOME"),opponents=teams.filter((t)=>t.kind==="OPPONENT");
  return <div className="stack"><header><h1>Chuẩn bị trận</h1><p>Chọn cặp đấu để theo dõi dữ liệu, scouting, đội hình, chiến thuật và bản chuẩn bị cuối.</p></header>
    <section className="panel"><h2>Cặp đấu mới</h2>{home?<><p>Đội nhà · {home.name}</p>
      <NewPreparation homeId={home.id} opponents={opponents}/></>:<Link href="/coach/teams">Tạo đội nhà</Link>}
      {!opponents.length&&<p><Link href="/coach/teams">Tạo đội đối thủ</Link> để chọn cặp đấu.</p>}</section>
    <section className="panel"><h2>Tiếp tục hồ sơ đã tạo</h2><p className="muted">Tối đa 50 hồ sơ gần nhất</p>
      <Directory label="hồ sơ chuẩn bị" empty="Chưa có hồ sơ chuẩn bị." entries={history.map((p)=>({
        id:p.id,title:p.home.name+" gặp "+(p.opponent?.name??"đối thủ chưa chọn"),
        subtitle:formatDateTime(p.createdAt),badge:p.selectedId?"Đã chốt đội hình":"Đang chuẩn bị",
        tone:p.selectedId?"home":"neutral",href:"/coach/preparations/"+p.id,
      }))} /></section></div>;
}
