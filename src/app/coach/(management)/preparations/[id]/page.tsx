import { BackButton } from "../../back-button";
import { resourceOwner } from "@/modules/auth/authorization";
import Link from "next/link";
import { PreparationStepper } from "./stepper";
import { TeamTabs } from "../../team-tabs";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { LineupService } from "@/modules/lineups/service";
import { TacticalService } from "@/modules/tactics/service";
import { readRoster } from "@/modules/teams/roster";
import { ownedPage, pageCoach } from "../../access";

export default async function Preparation({params,searchParams}:PageProps<"/coach/preparations/[id]">) {
  const {id}=await params,db=getDb(),owner=await resourceOwner(await pageCoach(),"preparation",id,"read");
  const prep=await ownedPage(id,(o,p)=>new LineupService(db).read(o,p));
  // Only IDs/counts are needed across both teams to determine workflow progress.
  const [teams,tactics]=await Promise.all([db.team.findMany({
    where:{id:{in:[prep.teamId,...(prep.opponentId?[prep.opponentId]:[])]}},
    select:{id:true,name:true,ownerId:true,rosters:{where:{activeTo:null},select:{playerId:true}}},
  }),new TacticalService(db).read(owner,id)]);
  const homeTeam=teams.find((t)=>t.id===prep.teamId);
  if(!homeTeam) notFound();
  const home={team:homeTeam,meetsHomeSize:prep.tournament ? prep.tournament.home.roster.length === 6 : homeTeam.rosters.length===6};
  const enemyTeam=teams.find((t)=>t.id===prep.opponentId);
  const enemy=enemyTeam?{team:enemyTeam}:null;
  const query=await searchParams;
  const selected=query.team??prep.teamId;
  if(typeof selected!=="string"||!teams.some((t)=>t.id===selected)) notFound();
  const rosterOwner=teams.find((t)=>t.id===selected)!.ownerId;
  const rosterAll=await readRoster(rosterOwner,selected);
  const registered=prep.tournament ? (selected===prep.teamId ? prep.tournament.home.roster : prep.tournament.away.roster) : null;
  const roster={...rosterAll,active:registered ? rosterAll.active.filter((m)=>registered.some((p)=>p.playerId===m.player.id)) : rosterAll.active};
  const members=teams.flatMap((t)=>t.rosters);
  const profiles=await db.playerRoleProfile.findMany({where:{playerId:{in:members.map((m)=>m.playerId)},queueId:{in:[420,440]}},
    select:{playerId:true,source:true,queueId:true}});
  const base="/coach/preparations/"+id,plan=tactics.plan;
  const final=plan?.finalized&&plan.generated.finalSheet&&!tactics.invalidated;
  const steps=[
    {name:"Kiểm tra roster",state:home.meetsHomeSize?"Đội nhà đủ 6 người":"Đội nhà cần đủ 6 người",
      href:"/coach/teams/"+prep.teamId,action:"Mở roster đội nhà",detail:"Khai báo vai trò chính và vai trò có thể thi đấu. Kiểm tra roster đối thủ bên dưới."},
    {name:"Đồng bộ và phân tích",state:"Kiểm tra dữ liệu từng tuyển thủ",href:"#player-data",action:"Xem tuyển thủ hai đội",
      detail:"Mở hồ sơ để đồng bộ Riot, sau đó tính phân tích. Chọn cùng nguồn và patch ở các bước tiếp theo."},
    {name:"Scouting đối thủ",state:prep.scoutingId?"Đã gắn báo cáo":"Chưa gắn báo cáo",
      href:enemy?"/coach/teams/"+enemy.team.id+"/scouting?prep="+id:null,action:"Tạo hoặc xem báo cáo đối thủ",
      detail:"Tạo báo cáo, rồi chốt báo cáo cho hồ sơ cặp đấu này."},
    {name:"Chọn đội hình",state:prep.selectedId?"Đã chốt đội hình":"Chưa chốt đội hình",
      href:"/coach/teams/"+prep.teamId+"/lineups?matrix=flex&prep="+id,action:"Phân tích Flex và chọn đội hình",
      detail:"Chọn và phân tích5 vị trí ở tab Flex, kiểm tra trận chung và dự bị rồi xác nhận; Solo/Duo hỗ trợ cân nhắc bộ đôi."},
    {name:"Chiến thuật bốn lớp",state:plan?"Đã có phiên bản "+plan.revision:"Chưa sinh chiến thuật",
      href:prep.selectedId?base+"/tactics":null,action:"Mở kế hoạch chiến thuật",
      detail:"Sau khi chốt đội hình, sinh kế hoạch và lưu điều chỉnh của HLV."},
    {name:"Cấm/chọn và phân vai",state:plan?.generated.home.composition.stage==="CONFIRMED"?"Có draft đã xác nhận":"Cần xác nhận draft",
      href:prep.selectedId?base+"/drafts":null,action:"Mở Draft Studio",
      detail:"Tạo Standard hoặc series Fearless, hoàn tất cấm/chọn, gán tướng theo vai trò và xác nhận."},
    {name:"Chốt bản chuẩn bị cuối",state:final?"Đã có bản chuẩn bị cuối":tactics.invalidated?"Cần kiểm tra lại draft sau hiệu chỉnh":"Chưa chốt bản cuối",
      href:final?base+"/final/"+plan!.revision:prep.selectedId?base+"/tactics":null,
      action:final?"Mở bản chuẩn bị cuối":"Kiểm tra và chốt chiến thuật",
      detail:"Sau khi xác nhận draft, lưu chỉnh sửa và chốt chiến thuật để mở bản chuẩn bị có thể in."},
  ];
  const hasProfiles = members.length > 0 && members.every((m) => profiles.some((p) => p.playerId === m.playerId));
  const current = final ? 6 : tactics.invalidated ? 5
    : plan?.generated.home.composition.stage === "CONFIRMED" ? 6
    : plan ? 5 : prep.selectedId ? 4 : prep.scoutingId ? 3
    : !home.meetsHomeSize ? 0 : hasProfiles ? 2 : 1;
  return <div className="stack"><header><BackButton href="/coach/preparations" />
    <h1>{home.team.name} gặp {enemy?.team.name??"đối thủ chưa chọn"}</h1>
    <p>{prep.tournament ? prep.tournament.name+" · BO"+prep.tournament.rules.bestOf+" · "+prep.tournament.rules.draftMode : "Hồ sơ lịch sử · chưa gắn giải"}</p><p>Quay lại đây sau mỗi bước để xem tiến độ và tiếp tục cùng hồ sơ cặp đấu.</p></header>
    {prep.tournament ? <PreparationStepper steps={steps} current={current} finished={Boolean(final)} /> : <section className="panel"><p>Hồ sơ lịch sử chỉ để xem. Tạo hồ sơ theo giải cho lần chuẩn bị mới.</p><Link href={base+"/tactics"}>Xem chiến thuật và bản chuẩn bị đã lưu →</Link></section>}
    <section id="player-data" className="panel"><h2>Dữ liệu tuyển thủ hai đội</h2>
      <p>Hồ sơ đã lưu có thể có mẫu rỗng hoặc dữ liệu cũ. Mở phân tích để kiểm tra cỡ mẫu và thời điểm tính.</p>
      <TeamTabs teams={[home.team,...(enemy?[enemy.team]:[])]} selected={selected} base={base} />
      <div><div className="row"><h3>{roster.team.name}</h3><Link href={"/coach/teams/"+roster.team.id}>Xem roster</Link></div>
        {!roster.active.length&&<p>Chưa có thành viên đang hoạt động.</p>}
        {roster.active.map((m)=><div className="item" key={m.id}><strong>{m.player.displayName}</strong>
          <p>{m.player.gameName}#{m.player.tagLine} · {m.primaryRole??"Chưa rõ vai trò"}</p>
          <p className="muted">Hồ sơ Flex · {[...new Set(profiles.filter((p)=>p.playerId===m.player.id&&p.queueId===440).map((p)=>p.source))].join(", ")||"Chưa tính"} · Solo/Duo tham khảo: {[...new Set(profiles.filter((p)=>p.playerId===m.player.id&&p.queueId===420).map((p)=>p.source))].join(", ")||"Chưa tính"}</p>
          <div className="row player-actions"><Link href={"/coach/players/"+m.player.id+"?queueId=440"}>Đồng bộ Riot</Link>
            <Link href={"/coach/players/"+m.player.id+"/analytics?queueId=440"}>Xem và tính phân tích</Link></div></div>)}</div>
    </section></div>;
}
