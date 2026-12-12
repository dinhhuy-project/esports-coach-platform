import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { listPlayers } from "@/modules/players/service";
import { rosterQuery, homeCapacity, type RoleSelection } from "@/modules/teams/contracts";
import { readRoster } from "@/modules/teams/roster";
import { ownedPage, pageCoach } from "../../access";
import { AddMemberForm, DeleteForm, MemberActions, TeamForm } from "../../forms";

const formatDate = { format: formatDateTime };
function Positions({ primaryRole, eligibleRoles }: RoleSelection) {
  const secondary = eligibleRoles.filter((role) => role !== primaryRole);
  return <span className="position-badge">{primaryRole && <Image unoptimized src={"/positions/"+primaryRole+".png"} width={18} height={18} alt="" />}{primaryRole ?? "Chưa rõ vai trò"}{secondary.length > 0 && <span className="flex-role"> · Flex {secondary.join(", ")}</span>}</span>;
}

export default async function TeamPage({ params, searchParams }: PageProps<"/coach/teams/[id]">) {
  const { id } = await params;
  const query = rosterQuery.safeParse({ historyPage: (await searchParams).historyPage });
  if (!query.success) notFound();
  const { historyPage } = query.data;
  const roster = await ownedPage(id, (ownerId, teamId) => readRoster(ownerId, teamId, historyPage));
  const { team, active, activeCount, meetsHomeSize, history } = roster;
  const home = team.kind === "HOME";
  const canAdd = !home || activeCount < homeCapacity;
  const players = canAdd ? await listPlayers((await pageCoach()).id) : [];
  const activeIds = new Set(active.map((member) => member.player.id));
  const path = "/api/v1/teams/" + id;

  return <>
    <header>
      <p className={"team-type" + (home ? "" : " opponent")}>{home ? "Đội nhà" : "Đối thủ"} · {team.region}</p>
      <h1>{team.name}</h1>
      <p><Link href="/coach/preparations">Chuẩn bị cặp đấu →</Link></p>
      {!home && <Link href={"/coach/teams/" + id + "/scouting"}>Báo cáo đối thủ</Link>}
      {home && <Link href={"/coach/teams/" + id + "/lineups"}>Phối hợp và đội hình</Link>}
      <p className="metric">{activeCount}{home && " / " + homeCapacity} cầu thủ</p>
      {home && <><div className="meter" aria-hidden="true">{Array.from({ length: homeCapacity }, (_, i) =>
        <i key={i} className={i < activeCount ? "filled" : ""} />)}</div>
        <p className={meetsHomeSize ? "ready" : "muted"}>{meetsHomeSize
          ? "Đủ sáu cầu thủ cho bước chọn đội hình."
          : "Cần thêm " + (homeCapacity - activeCount) + " cầu thủ trước khi chọn đội hình."}</p></>}
    </header>
    <div className="columns"><div className="stack">
      <section className="panel"><h2>Danh sách hiện tại</h2>
        {!active.length && <p className="muted">Đội chưa có cầu thủ.</p>}
        {active.map((member) => <article className="item roster-member" key={member.id}>
          <div className="row"><Link href={"/coach/players/" + member.player.id}>{member.player.displayName}</Link><Positions {...member} /></div>
          <p className="muted">{member.player.gameName}#{member.player.tagLine} · {member.player.platform}</p>
          <MemberActions opponent={!home} membershipId={member.id} url={path + "/roster/" + member.player.id} initial={{ primaryRole: member.primaryRole, eligibleRoles: member.eligibleRoles }} />
        </article>)}
      </section>
      <section className="panel"><h2>Lịch sử thành viên</h2>
        {!history.length && <p className="muted">Chưa có giai đoạn đã kết thúc trên trang này.</p>}
        {history.map((member) => <div key={member.id} className="item">
          <div className="row"><Link href={"/coach/players/" + member.player.id}>{member.player.displayName}</Link><Positions {...member} /></div>
          <p className="muted">{formatDate.format(member.activeFrom)} – {formatDate.format(member.activeTo!)}</p>
        </div>)}
        <div className="row">{historyPage > 1 && <Link scroll={false} href={"?historyPage=" + (historyPage - 1)}>Trang trước</Link>}
          {roster.hasMoreHistory && <Link scroll={false} href={"?historyPage=" + (historyPage + 1)}>Trang sau</Link>}</div>
      </section>
    </div><div className="stack">
      {canAdd && <section className="panel"><h2>Thêm thành viên</h2>
        <AddMemberForm opponent={!home} teamId={id} available={players.filter((p) => !activeIds.has(p.id))} />
      </section>}
      <section className="panel stack">
        <details><summary>Sửa thông tin đội</summary><TeamForm team={team} /></details>
        <DeleteForm url={path} label="Xóa đội" destination="/coach/teams" />
      </section>
    </div></div>
  </>;
}
