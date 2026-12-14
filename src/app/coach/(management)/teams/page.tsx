import { CreationDialog } from "../creation-dialog";
import { getDb } from "@/lib/db";
import { Directory } from "../directory";
import { directoryTeams } from "@/modules/teams/ownership";
import { pageCoach } from "../access";
import { TeamForm } from "../forms";

export default async function TeamsPage() {
  const actor = await pageCoach(), teams = await directoryTeams(actor);
  const accounts = actor.role === "ADMIN" ? await getDb().user.findMany({select:{id:true,email:true,role:true,disabled:true},orderBy:{email:"asc"}}) : undefined;
  const owners=accounts?.filter(a=>a.role==="USER"&&!a.disabled);
  const home = teams.find((team) => team.kind === "HOME" && team.coachId === actor.id);
  const opponents = teams.filter((team) => team.id !== home?.id);
  return <>
    <header className="creation-page-heading"><h1>Danh sách đội</h1>{(!home || actor.role === "ADMIN") && <CreationDialog title="Tạo đội"><TeamForm owners={owners} /></CreationDialog>}</header>
    {actor.role==="ADMIN" ? <section className="panel"><h2>Các đội ({teams.length})</h2>
      <Directory label="các đội" empty="Chưa có đội." entries={teams.map(t=>({
        id:t.id,title:t.name,subtitle:t.region+" · "+(t.coachId?"HLV: "+(accounts?.find(a=>a.id===t.coachId)?.email??"Tài khoản được gán"):"Chưa gán HLV"),
        badge:t.kind==="HOME"?"Đội thi đấu":"Đội đối thủ",href:"/coach/teams/"+t.id,
      }))}/>
    </section> : <div className="columns">
      <section className="panel"><h2>Đội nhà</h2>
        <Directory label="đội nhà" empty="Chưa có đội nhà." entries={home ? [{
          id:home.id,title:home.name,subtitle:home.region,badge:"Đội nhà",tone:"home",href:"/coach/teams/"+home.id,
        }] : []} />
      </section>
      <section className="panel"><h2>Đối thủ ({opponents.length})</h2>
        <Directory label="đội đối thủ" empty="Chưa có đội đối thủ." entries={opponents.map((team)=>({
          id:team.id,title:team.name,subtitle:team.region,badge:"Đối thủ",tone:"opponent",href:"/coach/teams/"+team.id,
        }))} />
      </section>
    </div>}
  </>;
}
