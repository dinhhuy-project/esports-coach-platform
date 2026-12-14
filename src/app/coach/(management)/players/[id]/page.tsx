import { z } from "zod";
import { BackButton } from "../../back-button";
import { resourceOwner } from "@/modules/auth/authorization";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { AccountOverview } from "../account-overview";
import { ChampionPortrait } from "./analytics/champion-portrait";
import { notFound } from "next/navigation";
import { rankedQueueQuery } from "@/modules/analytics/contracts";
import { readPlayer } from "@/modules/players/service";
import { ownedPage, pageCoach } from "../../access";
import { getDb } from "@/lib/db";
import { SyncService } from "@/modules/sync/service";
import { matchHistory } from "@/modules/sync/history";
import { SyncPanel } from "./sync-panel";
import { PlayerForm, DeleteForm } from "../../forms";

export default async function PlayerPage({ params, searchParams }: PageProps<"/coach/players/[id]">) {
  const { id } = await params;
  const search = await searchParams;
  const origin = z.uuid().safeParse(search.fromTeam);
  const fromTeam = origin.success ? origin.data : null;
  const originQuery = fromTeam ? "&fromTeam=" + fromTeam : "";
  const query = rankedQueueQuery.safeParse(search.queueId);
  if (!query.success) notFound();
  const queueId = query.data;
  const queueName = queueId === 420 ? "Solo/Duo" : "Linh hoạt";
  const player = await ownedPage(id, readPlayer, "player");
  const actor = await pageCoach();
  const ownerId = await resourceOwner(actor, "player", id, "read");
  const editable = await resourceOwner(actor,"player",id,"write").then(()=>true,()=>false);
  const [latest, history] = await Promise.all([new SyncService(getDb()).latest(ownerId, id, queueId), matchHistory(ownerId, id, 1, 5, queueId)]);
  return <>
    <header><BackButton href={fromTeam ? "/coach/teams/" + fromTeam : "/coach/players"} /><p className="team-type">Hồ sơ cầu thủ</p><h1>{player.displayName}</h1>
      <p>{player.gameName}#{player.tagLine} · {player.platform}</p>
      <Link href={"/coach/players/"+id+"/analytics?queueId="+queueId+originQuery}>Phân tích theo vai trò →</Link>
    </header>
    <AccountOverview player={player} />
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
      <nav aria-label="Hàng chờ xếp hạng" className="queue-tabs">
        <Link scroll={false} href={"?queueId=420"+originQuery} aria-current={queueId === 420 ? "page" : undefined}>Xếp hạng Đơn/Đôi</Link>
        <Link scroll={false} href={"?queueId=440"+originQuery} aria-current={queueId === 440 ? "page" : undefined}>Xếp hạng Linh hoạt</Link>
      </nav>
      <SyncPanel key={queueId} queueId={queueId} playerId={id} latest={latest} />
      <section className="panel"><h2>Trận {queueName} đã nhập gần nhất</h2>
        {!history.matches.length && <p>Chưa có trận đã đồng bộ.</p>}
        {history.matches.map(({ match, champion, role }) => <div className="item recent-match" key={match.externalMatchId}>
          <ChampionPortrait id={champion.id} size={44} />
          <div className="recent-match-info"><div className="row"><strong>{champion.name} · {role ?? "Chưa rõ vai trò"}</strong><span>Patch {match.patch}</span></div>
          <p>{match.externalMatchId} · {formatDateTime(match.playedAt)} · {Math.floor(match.durationSeconds / 60)} phút {match.durationSeconds % 60} giây</p>
          <p className="muted">{match.timeline?.status === "AVAILABLE" ? "Đã có timeline" : "Thiếu timeline"}</p></div>
        </div>)}
      </section>
    </div>{editable && <div className="stack">
      <section className="panel"><h2>Chỉnh sửa hồ sơ</h2><PlayerForm player={player} /></section>
      <section className="panel"><DeleteForm url={"/api/v1/players/" + id} label="Xóa hồ sơ" destination="/coach/players" /></section>
    </div>}</div>
  </>;
}
