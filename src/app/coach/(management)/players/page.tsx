import Link from "next/link";
import { listPlayers } from "@/modules/players/service";
import { pageCoach } from "../access";
import { PlayerForm } from "../forms";

export default async function PlayersPage() {
  const players = await listPlayers((await pageCoach()).id);
  return <>
    <header><h1>Cầu thủ</h1><p className="muted">{players.length} hồ sơ trong danh sách của bạn</p></header>
    <div className="columns"><section className="panel"><h2>Danh sách cầu thủ</h2>
      {!players.length && <p className="muted">Chưa có hồ sơ cầu thủ.</p>}
      {players.map((player) => <div key={player.id} className="item"><div className="row">
        <Link href={"/coach/players/" + player.id}>{player.displayName}</Link><span>{player.platform}</span></div>
        <p className="muted">{player.gameName}#{player.tagLine}</p></div>)}
    </section><section className="panel"><h2>Hồ sơ mới</h2><PlayerForm /></section></div>
  </>;
}
