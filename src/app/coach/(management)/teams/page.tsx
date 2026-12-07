import Link from "next/link";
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
        {home ? <div className="row item"><Link href={"/coach/teams/" + home.id}>{home.name}</Link><span>{home.region}</span></div>
          : <p className="muted">Chưa có đội nhà.</p>}
      </section>
      <section className="panel"><h2>Đối thủ ({opponents.length})</h2>
        {opponents.map((team) => <div key={team.id} className="row item"><Link href={"/coach/teams/" + team.id}>{team.name}</Link><span>{team.region}</span></div>)}
        {!opponents.length && <p className="muted">Chưa có đội đối thủ.</p>}
      </section>
    </div><section className="panel"><h2>Thêm đội</h2><TeamForm hasHome={Boolean(home)} /></section></div>
  </>;
}
