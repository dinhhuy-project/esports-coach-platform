import Link from "next/link";
import { readPlayer } from "@/modules/players/service";
import { ownedPage } from "../../access";
import { PlayerForm, DeleteForm } from "../../forms";

export default async function PlayerPage({ params }: PageProps<"/coach/players/[id]">) {
  const { id } = await params;
  const player = await ownedPage(id, readPlayer);
  return <>
    <header><p className="team-type">Hồ sơ cầu thủ</p><h1>{player.displayName}</h1>
      <p>{player.gameName}#{player.tagLine} · {player.platform}</p>
    </header>
    <div className="columns"><div className="stack">
      <section className="panel"><h2>Đội và vai trò hiện tại</h2>
        {!player.rosters.length && <p className="muted">Chưa có đội đang hoạt động.</p>}
        {player.rosters.map((entry) => <div className="item" key={entry.team.id}>
          <div className="row"><Link href={"/coach/teams/" + entry.team.id}>{entry.team.name}</Link>
            <span>{entry.team.kind === "HOME" ? "Đội nhà" : "Đối thủ"}</span></div>
          <p>Vai trò chính · {entry.primaryRole}</p>
          <p className="flex-role">Vai trò phụ · {entry.eligibleRoles.filter((r) => r !== entry.primaryRole).join(", ") || "Chưa khai báo"}</p>
        </div>)}
      </section>
      <section className="panel"><h2>Định danh Riot</h2><p>PUUID · {player.puuid ?? "Chưa có PUUID"}</p></section>
    </div><div className="stack">
      <section className="panel"><h2>Chỉnh sửa hồ sơ</h2><PlayerForm player={player} /></section>
      <section className="panel"><DeleteForm url={"/api/v1/players/" + id} label="Xóa hồ sơ" destination="/coach/players" /></section>
    </div></div>
  </>;
}
