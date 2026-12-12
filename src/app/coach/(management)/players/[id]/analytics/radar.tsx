"use client";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from "recharts";

type RadarPoint = { label: string; score: number | null };
type RadarVertex = { x: number; y: number; payload?: RadarPoint };
type RadarDot = { cx?: number; cy?: number; payload?: RadarPoint };

export function StyleRadar({ points, className = "style-radar", height = 220 }: { points: RadarPoint[]; className?: string; height?: number }) {
  const available = points.filter((p) => p.score !== null).length;
  const complete = available === points.length;
  return (
    <>
      <div aria-hidden="true" className={className}>
        <ResponsiveContainer width="100%" height={height} minWidth={0}>
          <RadarChart data={points} outerRadius={className === "performance-radar" ? "60%" : "72%"}>
            <PolarGrid stroke="var(--theme-border)" />
            <PolarAngleAxis dataKey="label" tick={{ fill: "var(--theme-muted)", fontSize: 11 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar
              dataKey="score"
              stroke="var(--theme-primary-tint)"
              fill="var(--theme-blue)"
              shape={({ points: vertices = [] }: { points?: RadarVertex[] }) => {
                const known = vertices.filter((p) => p.payload?.score != null);
                const coordinates = known.map((p) => p.x + "," + p.y).join(" ");
                return known.length >= 3
                  ? <polygon className="radar-evidence-area" points={coordinates} stroke="var(--theme-primary-tint)" fill="var(--theme-blue)" fillOpacity={0.22} strokeWidth={2} />
                  : <polyline points={coordinates} stroke="var(--theme-primary-tint)" fill="none" strokeWidth={2} />;
              }}
              fillOpacity={0.22}
              dot={({ cx, cy, payload }: RadarDot) => payload?.score == null
                ? <g />
                : <circle cx={cx} cy={cy} r={4} fill="var(--theme-primary-tint)" stroke="var(--theme-text)" />}
              isAnimationActive={false}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      {!complete && <p className="muted">Có dữ liệu ở {available}/{points.length} trục. Các điểm sáng biểu thị chỉ số đã tính được. Vùng xanh nối các trục có dữ liệu khi có từ 3 trục.</p>}
    </>
  );
}
