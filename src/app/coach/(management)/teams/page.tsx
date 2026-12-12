import { Directory } from "../directory";
import { listTeams } from "@/modules/teams/ownership";
import { pageCoach } from "../access";
import { TeamForm } from "../forms";

export default async function TeamsPage() {
  const teams = await listTeams((await pageCoach()).id);
  const home = teams.find((team) => team.kind === "HOME");
  const opponents = teams.filter((team) => team.kind === "OPPONENT");
  return <>
    <header><h1>Danh sách đội</h1></header>
    <div className="columns"><div className="stack">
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
    </div><section className="panel"><h2>Thêm đội</h2><TeamForm hasHome={Boolean(home)} /></section></div>
  </>;
}
