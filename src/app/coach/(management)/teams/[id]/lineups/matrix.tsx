"use client";
import { formatDateTime } from "@/lib/datetime";

import { useState } from "react";
import type { Role } from "@/config/player-analytics";
import type { LineupContext } from "@/engines/lineup/types";
import { pairKey } from "@/engines/lineup/synergy";
export const fmt = (n: number | null) =>
  n === null ? "Thiếu dữ liệu" : n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
const labels = { PRIOR_ONLY: "Mốc trung tính", OBSERVED: "Quan sát", PREDICTED: "Ước lượng", BLENDED: "Kết hợp" };
export function Matrix({ ctx }: { ctx: LineupContext }) {
  const [selection, setSelection] = useState<Record<string, Role>>(() =>
    Object.fromEntries(ctx.members.map((p) => [p.id, p.primaryRole])),
  );
  const [selected, setSelected] = useState<[string, string] | null>(null);
  const name = (id: string) => ctx.members.find((m) => m.id === id)?.name;
  const getPair = (a: string, b: string) => ctx.pairs[pairKey(a, selection[a], b, selection[b])];
  const pair = selected ? getPair(...selected) : null;
  return (
    <section className="panel stack">
      <div className="row">
        <h2>Ma trận phối hợp</h2>
        <strong>{(ctx.members.length * (ctx.members.length - 1)) / 2} cặp cầu thủ</strong>
      </div>
      <p className="muted">
        {ctx.source} · Solo/Duo 420 · Patch {ctx.patch ?? "tất cả"} · Giao của {ctx.limit} trận gần nhất mỗi người
        · {formatDateTime(ctx.asOf)} · {ctx.version}
      </p>
      <div className="slots position-slots">
        {ctx.members.map((m) => (
          <label key={m.id}>
            Vai trò của {m.name}
            <select
              value={selection[m.id]}
              onChange={(e) => setSelection({ ...selection, [m.id]: e.target.value as Role })}
            >
              {m.eligibleRoles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {ctx.members.length > 1 && (
        <div className="lineup-scroll" role="region" aria-label="Ma trận phối hợp cuộn ngang" tabIndex={0}>
          <table className="pair-grid">
            <caption>Chọn một cặp để xem bằng chứng</caption>
            <thead>
              <tr>
                <th scope="col">Cầu thủ</th>
                {ctx.members.map((m) => (
                  <th key={m.id} scope="col">
                    {m.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ctx.members.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.name}</th>
                  {ctx.members.map((b) => {
                    if (a.id === b.id) return <td key={b.id}>—</td>;
                    const p = getPair(a.id, b.id);
                    return (
                      <td key={b.id}>
                        <button
                          type="button"
                          aria-label={a.name + " và " + b.name}
                          onClick={() => setSelected([a.id, b.id])}
                        >
                          {fmt(p.combined)}
                          <small>
                            {labels[p.label]} · {p.games} trận
                          </small>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pair && (
        <article className="item" aria-live="polite">
          <h3>
            {name(pair.a)} ({pair.roleA}) × {name(pair.b)} ({pair.roleB})
          </h3>
          <p>
            {labels[pair.label]} · {fmt(pair.combined)} · Tin cậy {pair.confidence}
          </p>
          <p>
            Quan sát {fmt(pair.observed)} · Độ phủ quan sát {fmt(pair.observedCoverage * 100)}% · Ước lượng{" "}
            {fmt(pair.predicted)}
            {pair.label === "BLENDED" && " · Trọng số quan sát α " + fmt(pair.alpha * 100) + "%"}
          </p>
          <p>
            {pair.games} trận chung đúng bên và vai trò · {pair.wins}/{pair.results} kết quả biết là thắng · Cùng
            tham gia {pair.kills.joint}/{pair.kills.total} mạng và {pair.objectives.joint}/{pair.objectives.total}{" "}
            mục tiêu có credit.
          </p>
          <p>{pair.reason}</p>
          {pair.styleInputs.map((s) => (
            <p key={s.playerId}>
              {name(s.playerId)} · {s.axis} · {fmt(s.score)} · {s.games} trận có bằng chứng
            </p>
          ))}
          {pair.label === "PRIOR_ONLY" && <p>Mốc 50 chỉ để tham chiếu. Điểm đội hình bỏ qua cặp này.</p>}
          <details>
            <summary>Trận làm bằng chứng</summary>
            <p>{pair.matchIds.join(", ") || "Chưa có trận chung phù hợp."}</p>
          </details>
        </article>
      )}
    </section>
  );
}
