import { Directory } from "../directory";
import { notFound } from "next/navigation";
import { listPlayers } from "@/modules/players/service";
import { listTeams } from "@/modules/teams/ownership";
import { pageCoach } from "../access";
import { PlayerForm } from "../forms";
import { TeamTabs } from "../team-tabs";

export default async function PlayersPage({ searchParams }: PageProps<"/coach/players">) {
  const owner = (await pageCoach()).id;
  const teams = await listTeams(owner);
  const query = await searchParams;
  const selected = query.team ?? teams.find((t) => t.kind === "HOME")?.id ?? teams[0]?.id ?? "others";
  if (typeof selected !== "string" || (selected !== "others" && !teams.some((t) => t.id === selected))) notFound();
  const players = await listPlayers(owner, selected === "others" ? null : selected);
  return <>
    <header><h1>Cầu thủ</h1><p className="muted">Quản lý hồ sơ theo đội đang hoạt động</p></header>
    <div className="columns"><section className="panel"><h2>Danh sách cầu thủ</h2>
      <TeamTabs teams={teams} selected={selected} base="/coach/players" others />
      <p className="muted">{players.length} cầu thủ · {selected === "others" ? "Chưa thuộc đội nào" : teams.find((t) => t.id === selected)?.name}</p>
      <Directory key={selected} label="danh sách cầu thủ" empty="Chưa có cầu thủ trong nhóm này."
        entries={players.map((player) => ({ id: player.id, title: player.displayName,
          subtitle: player.gameName+"#"+player.tagLine, badge: player.platform, href: "/coach/players/"+player.id }))} />
    </section><section className="panel"><h2>Hồ sơ mới</h2><PlayerForm /></section></div>
  </>;
}
