import Link from "next/link";
import { readPlayer } from "@/modules/players/service";
import { ownedPage, pageCoach } from "../../access";
import { getDb } from "@/lib/db";
import { SyncService } from "@/modules/sync/service";
import { matchHistory } from "@/modules/sync/history";
import { SyncPanel } from "./sync-panel";
import { PlayerForm, DeleteForm } from "../../forms";

export default async function PlayerPage({ params }: PageProps<"/coach/players/[id]">) {
  const { id } = await params;
  const player = await ownedPage(id, readPlayer);
  const { id: ownerId } = await pageCoach();
  const [latest, history] = await Promise.all([new SyncService(getDb()).latest(ownerId, id), matchHistory(ownerId, id, 1, 5)]);
  const rank = player.soloRank;
  return <>
    <header><p className="team-type">Hồ sơ cầu thủ</p><h1>{player.displayName}</h1>
      <p>{player.gameName}#{player.tagLine} · {player.platform}</p>
      <Link href={"/coach/players/"+id+"/analytics"}>Phân tích theo vai trò →</Link>
    </header>
    <div className="columns"><div className="stack">
      <section className="panel"><h2>Đội và vai trò hiện tại</h2>
        {!player.rosters.length && <p className="muted">Chưa có đội đang hoạt động.</p>}
        {player.rosters.map((entry) => <div className="item" key={entry.team.id}>
          <div className="row"><Link href={"/coach/teams/" + entry.team.id}>{entry.team.name}</Link>
            <span>{entry.team.kind === "HOME" ? "Đội nhà" : "Đối thủ"}</span></div>
          <p>Vai trò chính · {entry.primaryRole ?? "Chưa rõ vai trò"}</p>
          <p className="flex-role">Vai trò phụ · {entry.eligibleRoles.filter((r) => r !== entry.primaryRole).join(", ") || "Chưa khai báo"}</p>
        </div>)}
      </section>
      <section className="panel"><h2>Định danh Riot</h2><p>PUUID · {player.puuid ?? "Chưa có PUUID"}</p></section>
      <section className="panel"><h2>Hạng Solo/Duo</h2>
        <p>{rank?.entry ? rank.entry.tier + " " + rank.entry.rank + " · " + rank.entry.leaguePoints + " LP" :
          rank ? "Chưa có hạng Solo/Duo." : "Chưa đồng bộ hạng."}</p>
        {rank && <p className="muted">{rank.platform} · {rank.fetchedAt} (UTC)</p>}
      </section>
      <SyncPanel playerId={id} latest={latest} opponent={player.rosters.some((r) => r.team.kind === "OPPONENT")} />
      <section className="panel"><h2>Trận Solo/Duo đã nhập gần nhất</h2>
        {!history.matches.length && <p>Chưa có trận đã đồng bộ.</p>}
        {history.matches.map(({ match, champion, role }) => <div className="item" key={match.externalMatchId}>
          <div className="row"><strong>{champion.name} · {role ?? "Chưa rõ vai trò"}</strong><span>Patch {match.patch}</span></div>
          <p>{match.externalMatchId} · {match.playedAt.toISOString().slice(0, 10)} UTC · {match.durationSeconds} giây</p>
          <p className="muted">{match.timeline?.status === "AVAILABLE" ? "Đã có timeline" : "Thiếu timeline"}</p>
        </div>)}
      </section>
    </div><div className="stack">
      <section className="panel"><h2>Chỉnh sửa hồ sơ</h2><PlayerForm player={player} /></section>
      <section className="panel"><DeleteForm url={"/api/v1/players/" + id} label="Xóa hồ sơ" destination="/coach/players" /></section>
    </div></div>
  </>;
}
