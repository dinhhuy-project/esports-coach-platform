"use client";
import { useState, type ReactNode } from "react";
import type { rankedOverview } from "@/engines/player/overview";
import { ChampionPortrait } from "./champion-portrait";

type Overview = ReturnType<typeof rankedOverview>;
type Row = Overview["champions"][number];
type Column = {
  title: string;
  value: (r: Row) => number | string | null;
  cell?: (r: Row) => ReactNode;
};
const num = (v: number | null, digits = 1) => v === null ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const pct = (v: number | null) => v === null ? "—" : num(100 * v) + "%";

function Results({ row }: { row: Row }) {
  const known = row.wins + row.losses;
  const unknown = row.games - known;
  return <div className="champ-record" title={`${row.games} trận · ${row.wins} thắng / ${row.losses} thua · ${unknown} chưa rõ`}>
    <span className="champ-record-bar">
      {row.wins > 0 && <span className="record-win" style={{flex:row.wins}}>{row.wins}T</span>}
      {row.losses > 0 && <span className="record-loss" style={{flex:row.losses}}>{row.losses}B</span>}
      {unknown > 0 && <span className="record-unknown" style={{flex:unknown}}>{unknown}?</span>}
    </span>
    <span className={row.winRate !== null && row.winRate >= .5 ? "winrate-positive" : "winrate-muted"}>{pct(row.winRate)}</span>
  </div>;
}
const metricColumn = (title: string, key: "damagePerMinute" | "visionPerMinute" | "csPerMinute" | "goldPerMinute" | "goldDiff15" | "killParticipation", percent = false): Column => ({
  title, value: (r) => r[key].mean,
  cell: (r) => <>{percent ? pct(r[key].mean) : num(r[key].mean)}<small>{r[key].count} trận</small></>,
});
const killsColumn = (title: string, key: "doubleKills" | "tripleKills" | "quadraKills" | "pentaKills"): Column => ({
  title, value: (r) => r[key].total, cell: (r) => <>{num(r[key].total)}<small>{r[key].count} trận</small></>,
});
const columns: Column[] = [
  { title: "Tướng", value: (r) => r.name, cell: (r) => <span className="champ-name">{r.id > 0 ? <ChampionPortrait id={r.id} size={38} /> : <span className="total-champ-icon" aria-hidden="true">Σ</span>}{r.name}</span> },
  { title: "Đã chơi", value: (r) => r.games, cell: (r) => <Results row={r} /> },
  { title: "KDA", value: (r) => r.kda, cell: (r) => <><strong className={r.kda !== null && r.kda >= 3 ? "kda-positive" : "kda-neutral"}>{num(r.kda, 2)}{r.kda !== null && ":1"}</strong><small title={r.kdaGames + " trận đủ K/D/A"}>
    {num(r.avgKills)} / {num(r.avgDeaths)} / {num(r.avgAssists)}{r.killParticipation.mean !== null && " ("+pct(r.killParticipation.mean)+")"}</small></> },
  metricColumn("Chênh vàng 15′", "goldDiff15"),
  {title:"Sát thương/phút",value:(r) => r.damagePerMinute.mean,cell:(r) => <>
    {num(r.damagePerMinute.mean)}<small>{r.damageShare.mean !== null ? pct(r.damageShare.mean)+" của đội" : r.damagePerMinute.count+" trận"}</small></>},
  metricColumn("Tầm nhìn/phút", "visionPerMinute"), metricColumn("CS/phút", "csPerMinute"),
  metricColumn("Vàng/phút", "goldPerMinute"), metricColumn("Tham gia hạ gục", "killParticipation", true),
  killsColumn("Double Kill", "doubleKills"), killsColumn("Triple Kill", "tripleKills"),
  killsColumn("Quadra Kill", "quadraKills"), killsColumn("Penta Kill", "pentaKills"),
];

export function ChampionTable({ champions, total }: { champions: Row[]; total: Row }) {
  const visible = columns.filter((c) => c.value(total) !== null || champions.some((r) => c.value(r) !== null));
  const [sort, setSort] = useState({ title: "Đã chơi", ascending: false });
  const column = visible.find((c) => c.title === sort.title) ?? visible[1];
  const ordered = [...champions].sort((a, b) => {
    const x = column.value(a), y = column.value(b);
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a.id - b.id;
    const diff = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "vi");
    return (sort.ascending ? diff : -diff) || a.id - b.id;
  });
  function cells(r: Row) {
    return visible.map((c, i) => {
      const content = c.cell ? c.cell(r) : c.value(r);
      return i === 0 ? <th scope="row" key={c.title}>{content}</th> : <td key={c.title}>{content}</td>;
    });
  }
  return <div className="champ-table" tabIndex={0} role="region" aria-label="Bảng chỉ số tướng">
    <table><caption>Tất cả vai trò · {champions.length} tướng · T thắng, B thua · K/D/A và các chỉ số mỗi phút là trung bình theo trận</caption>
      <thead><tr><th scope="col" className="champ-index">#</th>{visible.map((c,i) => <th key={c.title} scope="col"
        aria-sort={c.title === column.title ? sort.ascending ? "ascending" : "descending" : undefined}>
        <button type="button" onClick={() => setSort({ title: c.title, ascending: c.title === column.title ? !sort.ascending : i === 0 })}>
          {c.title}<span aria-hidden="true">{c.title === column.title ? sort.ascending ? "▴" : "▾" : "↕"}</span>
        </button></th>)}</tr></thead>
      <tbody><tr className="champ-total"><td className="champ-index">–</td>{cells(total)}</tr>
        {ordered.map((r, index) => <tr key={r.id}><td className="champ-index">{index+1}</td>{cells(r)}</tr>)}</tbody>
    </table></div>;
}
