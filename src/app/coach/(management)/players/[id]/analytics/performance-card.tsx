import { InfoTip } from "./info-tip";
import { formatDateTime } from "@/lib/datetime";
import type { rankedOverview } from "@/engines/player/overview";
import { performanceMetrics } from "@/engines/player/performance";
import { StyleRadar } from "./radar";

export function PerformanceCard({ data }: { data: ReturnType<typeof rankedOverview> }) {
  const metrics = performanceMetrics(data);
  const format = (value: number, percent: boolean) => value.toLocaleString("vi-VN", {
    style: percent ? "percent" : "decimal", maximumFractionDigits: percent ? 1 : 2,
  });
  return <section className="style-card performance-card" aria-label="Chỉ số hiệu suất từ trận đấu">
    <h3 aria-label="Chỉ số hiệu suất">Chỉ số hiệu suất <InfoTip label="Chỉ số hiệu suất">Bảy chỉ số từ trận đấu đã nhập, tổng hợp tất cả vai trò trong cùng hàng chờ và bộ lọc. Radar và thanh quy đổi theo trần hiển thị cố định; số bên cạnh là giá trị thực. Mỗi chỉ số có cỡ mẫu riêng.</InfoTip></h3>
    <p className="performance-scope">{data.games} trận · Tất cả vai trò · {formatDateTime(data.asOf)}</p>
    <div className="performance-layout">
      <div className="performance-chart">
        <StyleRadar points={metrics.map((m) => ({ label: m.axis, score: m.score }))}
          className="performance-radar" height={225} />
      </div>
      <div className="performance-values">
        {metrics.map((m) => <div className="performance-metric" key={m.key} data-metric={m.key}>
          <div className="performance-value-line">
            <span>{m.label}</span>
            <InfoTip label={m.label}>{m.description+" Trần hiển thị "+format(m.max,m.percent)+"."}</InfoTip>
            <strong>{m.value === null ? "Chưa có dữ liệu" : format(m.value,m.percent)+(m.key === "kda" ? ":1" : "")}</strong>
          </div>
          {m.score !== null && <meter aria-label={m.label} min={0} max={100} value={m.score} />}
          <small>{m.count} trận có dữ liệu</small>
        </div>)}
      </div>
    </div>
    <details className="performance-scale"><summary>Thang hiển thị biểu đồ</summary>
      <p>Radar và thanh hiển thị từ 0 đến 100 theo trần cố định. Giá trị vượt trần vẫn hiển thị đầy đủ ở số bên cạnh.
        Điểm trên biểu đồ là tỷ lệ so với trần hiển thị.</p>
      <p>KDA 6 · KP 100% · Tỷ trọng sát thương 50% · DPM 1.500 · CSM 12 · GPM 600 · VSPM 2.</p>
      <small>performance-display-1.0.0</small>
    </details>
  </section>;
}
