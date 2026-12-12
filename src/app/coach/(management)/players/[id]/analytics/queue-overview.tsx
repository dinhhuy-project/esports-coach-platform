import { AccountOverview, type AccountPlayer } from "../../account-overview";
import { InfoTip } from "./info-tip";
import { formatDateTime } from "@/lib/datetime";
import Image from "next/image";
import type { rankedOverview } from "@/engines/player/overview";
import type { Source } from "@/engines/player/types";
import championClasses from "@/config/champion-classes.json";
import { ChampionPortrait } from "./champion-portrait";
import { ActivityChart } from "./activity-chart";

type Overview = ReturnType<typeof rankedOverview>;
const fmt = (n: number | null, digits = 1) => n === null ? "—" : n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const pct = (n: number | null) => n === null ? "—" : fmt(n * 100) + "%";
const clock = (s: number | null) => s === null ? "—" : Math.floor(Math.round(s)/60) + ":" + String(Math.round(s)%60).padStart(2,"0");
const classLabels: Record<string,string> = { Fighter: "Đấu sĩ", Mage: "Pháp sư", Assassin: "Sát thủ", Tank: "Đỡ đòn", Marksman: "Xạ thủ", Support: "Hỗ trợ" };
const roleLabels = { TOP: "Đường trên", JUNGLE: "Đi rừng", MID: "Đường giữa", ADC: "Xạ thủ", SUPPORT: "Hỗ trợ" };

function Comparison({ label, recent, full, format }: {
  label: string; recent: number | null; full: number | null; format: (v: number | null) => string;
}) {
  if (recent === null || full === null) return null;
  const max = Math.max(recent ?? 0, full ?? 0, .01);
  return <div className="comparison"><small>{label}</small><strong>{format(recent)}</strong>
    <div className="comparison-track">{recent !== null && <i style={{ width: 92*recent/max + "%" }} />}
      {full !== null && <b style={{ left: 92*full/max + "%" }} />}</div><small>Toàn mẫu {format(full)}</small></div>;
}

export function QueueOverview({ player, source, data }: {
  player: AccountPlayer; source: Source; data: Overview;
}) {
  const window = data.latest;
  const { champions } = data;
  const topShare = (n: number) => champions.slice(0,n).reduce((sum,c) => sum+c.games,0)/data.games;
  const knownSides = data.sides.reduce((sum,s) => sum + s.games, 0);
  const catalogTotal = Object.keys(championClasses).length;
  const catalogPlayed = champions.filter((c) => Object.hasOwn(championClasses, c.id)).length;
  return <section className="queue-summary" aria-label="Tổng quan hàng chờ">
    <section className="summary-head"><div className="row"><h2 aria-label="Phong cách chơi">Phong cách chơi <InfoTip label="Phong cách chơi">Tổng quan các trận đã nhập và tính cho nguồn, hàng chờ và bộ lọc hiện tại. Thống kê giới hạn trong mẫu đang xem.</InfoTip></h2>
      <span className={source === "DEMO" ? "demo" : "team-type"}>{source} · {data.games} trận</span></div>
      {data.games > 0 && <div className="queue-kpis">
        <div><small>Trận đã chơi</small><strong>{data.games}</strong><small>{data.wins} thắng / {data.losses} thua · {data.games} trận có vai trò</small></div>
        {data.winRate !== null && <div><small>Tỷ lệ thắng</small><strong>{pct(data.winRate)}</strong><small>{data.wins+data.losses} kết quả</small></div>}
        {data.kda !== null && <div><small>KDA gộp</small><strong>{fmt(data.kda,2)}</strong><small>{data.kdaGames} trận đủ K/D/A</small></div>}
        <div><small>Tổng thời gian</small><strong>{Math.floor(data.duration/3600)}h {Math.floor(data.duration/60)%60}m</strong><small>Trung bình {clock(data.averageDuration)}</small></div>
        <div><small>Tướng đã chơi</small><strong>{champions.length}</strong><small>{catalogPlayed} / {catalogTotal} tướng bản 16.24.1</small></div>
      </div>}
    </section>
    {source === "RIOT" && <AccountOverview player={player} />}
    {data.games > 0 && <>
      <div className="style-board">
        <div>
          <section className="style-card"><div className="row"><h3 aria-label="Phong độ gần đây">Phong độ gần đây <InfoTip label="Phong độ gần đây">So sánh tối đa 20 trận gần nhất với toàn bộ mẫu hiện tại. Vạch đánh dấu biểu thị giá trị toàn mẫu.</InfoTip></h3><small>{window.games} trận gần nhất / {data.games} trận trong mẫu</small></div>
            <div className="compare-grid">
              <Comparison label="Tỷ lệ thắng" recent={window.winRate} full={data.winRate} format={pct} />
              <Comparison label="KDA gộp" recent={window.kda} full={data.kda} format={(v) => fmt(v,2)} />
              <Comparison label="Tham gia hạ gục" recent={window.killParticipation.mean} full={data.killParticipation.mean} format={pct} />
              <Comparison label="Thời lượng trung bình" recent={window.averageDuration} full={data.averageDuration} format={clock} />
            </div></section>
          <section className="style-card"><h3 aria-label="Phân bố vai trò">Phân bố vai trò <InfoTip label="Phân bố vai trò">Tỷ lệ trận ở mỗi vị trí được ghi nhận trong lịch sử. Không dùng để tự thay đổi vai trò đủ điều kiện của tuyển thủ.</InfoTip></h3>
            <div className="role-strip" aria-hidden="true">{data.roles.map((r) => <i key={r.role} style={{width:(100*r.games/data.games) + "%", flex:"none"}} />)}</div>
            <div className="role-cards">{data.roles.map((r) => <div key={r.role}>
              <Image unoptimized src={`/positions/${r.role}.png`} width={30} height={30} alt="" />
              <small>{roleLabels[r.role]}</small><strong>{pct(r.games/data.games)}</strong><small>{r.games} trận</small>
            </div>)}</div></section>
          {data.classes.length > 0 && <section className="style-card"><h3 aria-label="Nhóm tướng thường chơi">Nhóm tướng thường chơi <InfoTip label="Nhóm tướng thường chơi">Nhóm chính của tướng theo Data Dragon, tổng hợp theo số trận. Top 1, 3 và 5 cho biết mức tập trung bể tướng.</InfoTip></h3>
            {data.classes.map((c) => <div className="style-bar" key={c.name}><span>{classLabels[c.name] ?? c.name}</span>
              <div><i style={{width:(100*c.count/data.games) + "%"}} /></div><b>{pct(c.count/data.games)}</b></div>)}
            <small>Nhóm chính theo Data Dragon · {data.classes.reduce((n,c) => n+c.count,0)}/{data.games} trận có nhãn</small>
            <div className="pool-focus">{[1,3,5].map((n) => <div key={n}><small>Top {n} tướng</small><strong>{pct(topShare(n))}</strong></div>)}</div>
          </section>}
        </div>
        <div>
          {knownSides > 0 && <section className="style-card"><h3 aria-label="Hiệu quả theo bên">Hiệu quả theo bên <InfoTip label="Hiệu quả theo bên">Tỷ lệ thắng và số trận bên xanh hoặc đỏ. Chỉ tính kết quả và bên thi đấu đã xác định được.</InfoTip></h3>
            <div className="side-pair">{data.sides.filter((s) => s.results > 0).map((s) => <div key={s.side}><small>{s.side === "BLUE" ? "Bên xanh" : "Bên đỏ"}</small>
              <strong>{pct(s.results ? s.wins/s.results : null)}</strong><small>{s.wins} thắng / {s.results} kết quả</small></div>)}</div>
            <div className="side-split" aria-hidden="true">{data.sides.map((s) => <i key={s.side} style={{width:(knownSides ? 100*s.games/knownSides : 0) + "%", flex:"none"}} />)}</div>
            <small>Tỷ trọng số trận · {data.sides[0].games} xanh / {data.sides[1].games} đỏ · {knownSides}/{data.games} trận rõ bên</small>
          </section>}
          <ActivityChart weekdays={data.weekdays} hours={data.activity} />
          <section className="style-card"><h3 aria-label="Phong độ gần nhất">Phong độ gần nhất <InfoTip label="Phong độ gần nhất">Tối đa 10 trận mới nhất trong mẫu. T là thắng, B là thua, dấu hỏi là kết quả chưa xác định.</InfoTip></h3><ol className="result-strip">{data.recent.map((g) => <li key={g.id} data-result={String(g.win)}
            title={g.championName + " · " + formatDateTime(g.playedAt)}><ChampionPortrait id={g.championId} size={25} />
            <small>{g.win === null ? "?" : g.win ? "T" : "B"}</small></li>)}</ol><small>Mới đến cũ · T thắng / B thua / ? chưa rõ</small></section>
        </div>
      </div>
    </>}
    {data.asOf && <small>Tính đến {formatDateTime(data.asOf)}</small>}
    {!data.games && <p className="muted">Chưa có mẫu phân tích cho hàng chờ và nguồn này.</p>}
  </section>;
}
