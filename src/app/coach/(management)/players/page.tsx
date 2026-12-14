import { CreationDialog } from "../creation-dialog";
import { getDb } from "@/lib/db";
import { resourceOwner } from "@/modules/auth/authorization";
import { Directory } from "../directory";
import { notFound } from "next/navigation";
import { listPlayers, playerFields } from "@/modules/players/service";
import { directoryTeams } from "@/modules/teams/ownership";
import { pageCoach } from "../access";
import { PlayerForm } from "../forms";
import { TeamTabs } from "../team-tabs";

export default async function PlayersPage({ searchParams }: PageProps<"/coach/players">) {
  const actor = await pageCoach(), owner = actor.id;
  const teams = (await directoryTeams(actor)).sort((a,b) =>
    Number(b.kind === "HOME" && b.coachId === owner) - Number(a.kind === "HOME" && a.coachId === owner));
  const query = await searchParams;
  const selected = query.team ?? teams.find((t) => t.kind === "HOME" && t.coachId === owner)?.id ?? teams[0]?.id ?? "others";
  if (typeof selected !== "string" || (selected !== "others" && !teams.some((t) => t.id === selected))) notFound();
  const players = selected==="others" && actor.role==="ADMIN" ? await getDb().player.findMany({where:{rosters:{none:{activeTo:null}}},select:playerFields,orderBy:[{displayName:"asc"},{id:"asc"}]}) : await listPlayers(selected === "others" ? owner : await resourceOwner(actor, "team", selected, "read"), selected === "others" ? null : selected);
  return <>
    <header className="creation-page-heading"><div><h1>Cầu thủ</h1><p className="muted">Quản lý hồ sơ theo đội đang hoạt động</p></div><CreationDialog title="Tạo hồ sơ"><PlayerForm/></CreationDialog></header>
    <section className="panel"><h2>Danh sách cầu thủ</h2>
      <TeamTabs teams={teams.map(({id,name})=>({id,name}))} selected={selected} base="/coach/players" others />
      <p className="muted">{players.length} cầu thủ · {selected === "others" ? "Chưa thuộc đội nào" : teams.find((t) => t.id === selected)?.name}</p>
      <Directory key={selected} label="danh sách cầu thủ" empty="Chưa có cầu thủ trong nhóm này."
        entries={players.map((player) => ({ id: player.id, title: player.displayName,
          subtitle: player.gameName+"#"+player.tagLine, badge: player.platform, href: "/coach/players/"+player.id }))} />
    </section>
  </>;
}
