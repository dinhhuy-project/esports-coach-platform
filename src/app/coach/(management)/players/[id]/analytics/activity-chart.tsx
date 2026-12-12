"use client";
import { InfoTip } from "./info-tip";
import { useState } from "react";
import type { rankedOverview } from "@/engines/player/overview";

export function ActivityChart({ weekdays, hours }: {
  weekdays: ReturnType<typeof rankedOverview>["weekdays"];
  hours: ReturnType<typeof rankedOverview>["activity"];
}) {
  const [rate, setRate] = useState(false);
  const peak = Math.max(1, ...weekdays.map((d) => d.games));
  const hourPeak = Math.max(1, ...hours.map((h) => h.games));
  return <section className="style-card"><div className="row"><h3 aria-label="Hoạt động trong tuần">Hoạt động trong tuần <InfoTip label="Hoạt động trong tuần">Phân bố trận theo ngày và giờ bắt đầu theo giờ Việt Nam. Nút Tỷ lệ thắng chuyển biểu đồ ngày sang tỷ lệ thắng của các kết quả xác định.</InfoTip></h3>
    <button className="chart-mode" aria-pressed={rate} onClick={() => setRate(!rate)}>Tỷ lệ thắng</button></div>
    <div className="week-chart">{weekdays.map((d) => {
      const winRate = d.results ? Math.round(100*d.wins/d.results) : null;
      const value = rate ? winRate : d.games;
      return <div key={d.day} title={`${d.games} trận · ${d.wins} thắng / ${d.results} kết quả`}>
        <span>{value === null ? "—" : value + (rate ? "%" : "")}</span>
        <div className="week-track"><i style={{height: (rate ? winRate ?? 0 : 100*d.games/peak) + "%"}} /></div>
        <small>{d.day === 6 ? "CN" : "Th " + (d.day + 2)}</small></div>;
    })}</div>
    <h4>Khung giờ bắt đầu · UTC+7</h4>
    {hours.map((h) => <div className="style-bar" key={h.startHour}><span>{h.startHour}–{h.startHour + 4}h</span>
      <div><i style={{width: (100*h.games/hourPeak) + "%"}} /></div><b>{h.games} trận</b></div>)}
  </section>;
}
