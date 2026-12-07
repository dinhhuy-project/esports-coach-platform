"use client";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from "recharts";

export function StyleRadar({ points }: { points: { label: string; score: number }[] }) {
  return (
    <div aria-hidden="true" className="style-radar">
      <ResponsiveContainer width="100%" height={220} minWidth={0}>
        <RadarChart data={points} outerRadius="72%">
          <PolarGrid stroke="#42516b" />
          <PolarAngleAxis dataKey="label" tick={{ fill: "#c3d4e7", fontSize: 11 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            dataKey="score"
            stroke="#71d3ff"
            fill="#38bdf8"
            fillOpacity={0.22}
            dot
            isAnimationActive={false}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
