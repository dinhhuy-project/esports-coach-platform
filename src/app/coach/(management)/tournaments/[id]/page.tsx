import "../registration.css";
import { BackButton } from "../../back-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { pageCoach } from "../../access";
import { TournamentService } from "@/modules/tournaments/service";
import { rankEligibility } from "@/modules/tournaments/contracts";
import { storedRank } from "@/integrations/riot/contracts";
import { formatDateTime } from "@/lib/datetime";
import { TournamentForm, RegistrationForm, RulesSummary } from "../forms";
export default async function TournamentPage({params}:PageProps<"/coach/tournaments/[id]">) {
  const {id}=await params;if(!z.uuid().safeParse(id).success)notFound();
  const actor=await pageCoach(),db=getDb();
  if(!await db.tournament.findUnique({where:{id},select:{id:true}}))notFound();
  const tournament=await new TournamentService(db).read(id);
  const teams=await db.team.findMany({where:{kind:"HOME",...(actor.role==="ADMIN"?{}:{coachId:actor.id})},include:{rosters:{where:{activeTo:null},include:{player:true},orderBy:{homeSlot:"asc"}}}});
  const choices=teams.map((t)=>{const entry=tournament.entries.find((e)=>e.teamId===t.id);return {id:t.id,name:t.name,revision:entry?.revision??-1,selected:entry?.roster.map((r)=>r.playerId)??[],members:t.rosters.map((r)=>{
    const raw=tournament.rules.queueId===420?r.player.soloRank:r.player.flexRank,parsed=storedRank.safeParse(raw);
    return {id:r.playerId,name:r.player.displayName,role:r.primaryRole??"Chưa rõ",rank:parsed.success&&parsed.data.entry?parsed.data.entry.tier+" "+parsed.data.entry.rank:"Chưa xếp hạng",reason:rankEligibility(tournament.rules,raw,r.player.platform,new Date())};
  })};});
  return <div className="stack"><header><BackButton href="/coach/tournaments" /><h1>{tournament.name}</h1><RulesSummary rules={tournament.rules}/><p>Phiên bản luật {tournament.revision+1}</p></header>
    <div className="columns"><section className="panel"><h2>Đăng ký tuyển thủ</h2><RegistrationForm tournamentId={id} teams={choices}/></section>
      <section className="panel stack"><h2>Các đội đã đăng ký</h2>{tournament.entries.map((e)=><details key={e.id}><summary>{e.team.name} · 6 người · {e.ruleVersion===tournament.revision?"Đã chốt":"Cần đăng ký lại theo luật mới"}</summary>
        <p className="muted">{formatDateTime(e.registeredAt)} · Đăng ký lần {e.revision+1}</p>{e.roster.map((p)=><p key={p.playerId}><Link href={"/coach/players/"+p.playerId}>{p.name}</Link> · {p.primaryRole} · {p.rank?.entry?p.rank.entry.tier+" "+p.rank.entry.rank:"Không có rank"}</p>)}</details>)}
        {!tournament.entries.length&&<p>Chưa có đội đăng ký.</p>}<Link href={"/coach/preparations?tournament="+id}>Chuẩn bị trận theo giải →</Link></section></div>
    {actor.role==="ADMIN"&&<section className="panel"><details><summary>Chỉnh sửa giải và quy tắc</summary><TournamentForm initial={{id,name:tournament.name,revision:tournament.revision,rules:tournament.rules}}/></details></section>}
  </div>;
}
