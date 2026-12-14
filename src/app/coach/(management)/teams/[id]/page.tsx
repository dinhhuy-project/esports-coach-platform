import { BackButton } from "../../back-button";
import { getDb } from "@/lib/db";
import { CreationDialog } from "../../creation-dialog";
import { resourceOwner } from "@/modules/auth/authorization";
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
  const roster = await ownedPage(id, (ownerId, teamId) => readRoster(ownerId, teamId, historyPage), "team");
  const { team, active, activeCount, history } = roster;
  const meetsHomeSize = activeCount >= 6;
  const home = team.kind === "HOME";
  const actor = await pageCoach(), ownerId = await resourceOwner(actor, "team", id, "read");
  const assignment=await getDb().team.findUnique({where:{id},select:{coachId:true,coach:{select:{email:true}}}});
  const editable = actor.role === "ADMIN" || assignment?.coachId === actor.id;
  const canAdd = editable;
  const players = canAdd && (actor.role === "ADMIN" || ownerId === actor.id) ? await listPlayers(ownerId) : [];
  const activeIds = new Set(active.map((member) => member.player.id));
  const path = "/api/v1/teams/" + id;

  return <>
    <header><BackButton href="/coach/teams" />
      <p className="team-coach-label">{assignment?.coach ? "HLV: "+assignment.coach.email : "Chưa gán HLV"} · {team.region}</p>
      <h1>{team.name}</h1>
      <nav className="team-header-actions" aria-label="Thao tác với đội">
        <Link className="team-primary-action" href="/coach/preparations">Chuẩn bị cặp đấu <span aria-hidden="true">→</span></Link>
        {(!home || assignment?.coachId !== actor.id) && <Link href={"/coach/teams/" + id + "/scouting"}>Báo cáo đối thủ</Link>}
        {home && editable && <Link href={"/coach/teams/" + id + "/lineups"}>Phối hợp và đội hình</Link>}
      </nav>
      <p className="metric">{activeCount} cầu thủ</p>
      {home && <><div className="meter" aria-hidden="true">{Array.from({ length: homeCapacity }, (_, i) =>
        <i key={i} className={i < activeCount ? "filled" : ""} />)}</div>
        <p className={meetsHomeSize ? "ready" : "muted"}>{meetsHomeSize
          ? "Có thể chọn sáu tuyển thủ để đăng ký giải."
          : "Cần thêm " + (homeCapacity - activeCount) + " cầu thủ trước khi đăng ký giải."}</p></>}
    </header>
    <div className="columns"><div className="stack">
      <section className="panel"><div className="row"><h2>Danh sách hiện tại</h2>{canAdd && <CreationDialog title="Thêm thành viên"><AddMemberForm opponent={!home} teamId={id} available={players.filter((p) => !activeIds.has(p.id))}/></CreationDialog>}</div>
        {!active.length && <p className="muted">Đội chưa có cầu thủ.</p>}
        {active.map((member) => <article className="item roster-member" key={member.id}>
          <div className="row"><Link href={"/coach/players/" + member.player.id + "?fromTeam=" + id}>{member.player.displayName}</Link><Positions {...member} /></div>
          <p className="muted">{member.player.gameName}#{member.player.tagLine} · {member.player.platform}</p>
          {editable && <MemberActions opponent={!home} membershipId={member.id} url={path + "/roster/" + member.player.id} initial={{ primaryRole: member.primaryRole, eligibleRoles: member.eligibleRoles }} />}
        </article>)}
      </section>
      <section className="panel"><h2>Lịch sử thành viên</h2>
        {!history.length && <p className="muted">Chưa có giai đoạn đã kết thúc trên trang này.</p>}
        {history.map((member) => <div key={member.id} className="item">
          <div className="row"><Link href={"/coach/players/" + member.player.id + "?fromTeam=" + id}>{member.player.displayName}</Link><Positions {...member} /></div>
          <p className="muted">{formatDate.format(member.activeFrom)} – {formatDate.format(member.activeTo!)}</p>
        </div>)}
        <div className="row">{historyPage > 1 && <Link scroll={false} href={"?historyPage=" + (historyPage - 1)}>Trang trước</Link>}
          {roster.hasMoreHistory && <Link scroll={false} href={"?historyPage=" + (historyPage + 1)}>Trang sau</Link>}</div>
      </section>
    </div><div className="stack">
      {editable && <section className="panel stack">
        <details><summary>Sửa thông tin đội</summary><TeamForm team={team} /></details>
        <DeleteForm url={path} label="Xóa đội" destination="/coach/teams" />
      </section>}
    </div></div>
  </>;
}
