"use client";
import { formatDateTime } from "@/lib/datetime";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { roles } from "@/config/player-analytics";
import { objectives, objectiveLabels, dimensions, type Objective } from "@/config/lineup";
import { comparison, ranked } from "@/engines/lineup/generate";
import type { LineupContext, Locks } from "@/engines/lineup/types";
import type { PreparationView } from "@/modules/lineups/service";
import { fmt } from "./matrix";

const dimLabels = {
  performance: "Hiệu suất",
  synergy: "Phối hợp",
  consistency: "Ổn định",
  early: "Đầu trận",
  mid: "Giữa trận",
  vision: "Kiểm soát bản đồ",
};
export function Workbench({
  teamId,
  live,
  prep,
  opponents,
}: {
  teamId: string;
  live: LineupContext;
  prep: PreparationView | null;
  opponents: { id: string; name: string }[];
}) {
  const router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [goal, setGoal] = useState<Objective>(prep?.confirmation?.objective ?? "DEFAULT"),
    [chosen, setChosen] = useState(""),
    [base, setBase] = useState("");
  const ctx = prep?.context ?? live,
    frozen = prep?.confirmation;
  const options = ranked(prep?.options ?? [], goal);
  const selected = options.find((o) => o.id === (frozen?.optionId ?? chosen)) ?? options[0];
  const baseline = options.find((o) => o.id === base) ?? ranked(options, "DEFAULT")[0];
  const name = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;
  const describe = (o: typeof selected) => roles.map((r) => name(o.starters[r])).join(" / ");
  const diff = selected && baseline ? comparison(selected, baseline) : null;
  async function post(url: string, body: object, onSuccess?: (data: { id: string }) => void) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/v1/" + url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.replace("/coach");
        return;
      }
      if (!res.ok) {
        setError(data.error.message);
        return;
      }
      onSuccess?.(data);
      router.refresh();
    } catch {
      setError("Không thể kết nối. Hãy tải lại hồ sơ.");
    } finally {
      setBusy(false);
    }
  }
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void post("preparations", { teamId, opponentId: f.get("opponentId") || null }, (p) =>
      router.push(
        "?" +
          new URLSearchParams({ prep: p.id, source: live.source, ...(live.patch ? { patch: live.patch } : {}) }),
        { scroll: false },
      ),
    );
  }
  function generate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!prep) return;
    const f = new FormData(e.currentTarget),
      locks: Locks = {};
    for (const slot of [...roles, "BENCH"] as const) {
      const value = f.get(slot);
      if (value) locks[slot] = String(value);
    }
    void post("preparations/" + prep.id + "/lineups", {
      expectedRevision: prep.revision,
      source: live.source,
      patch: live.patch,
      locks,
    });
  }
  return (
    <div className="stack">
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Đang lưu…</p>}
      {!prep ? (
        <section className="panel">
          <h2>Hồ sơ chuẩn bị</h2>
          <form onSubmit={create} className="stack">
            <label>
              Đội đối thủ
              <select name="opponentId">
                <option value="">Chọn sau</option>
                {opponents.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={busy}>Tạo hồ sơ chuẩn bị</button>
          </form>
        </section>
      ) : (
        !frozen && (
          <section className="panel">
            <h2>Khóa vị trí</h2>
            <form onSubmit={generate} className="stack">
              <div className="slots position-slots">
                {([...roles, "BENCH"] as const).map((slot) => (
                  <label key={slot}>
                    {slot === "BENCH" ? "Dự bị" : slot}
                    <select name={slot} defaultValue={ctx.locks[slot] ?? ""}>
                      <option value="">Tự chọn</option>
                      {live.members
                        .filter((m) => slot === "BENCH" || m.eligibleRoles.includes(slot))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
              <p>
                Nguồn lần sinh này · {live.source} · Patch {live.patch ?? "tất cả"}
              </p>
              <button disabled={busy || live.members.length !== 6}>Sinh đội hình</button>
            </form>
            {live.members.length !== 6 && <p>Cần đúng sáu cầu thủ đang hoạt động.</p>}
            {prep.reason && <p role="status">{prep.reason}</p>}
          </section>
        )
      )}
      {frozen && (
        <section className="panel">
          <h2>Đội hình đã xác nhận</h2>
          <p>
            {objectiveLabels[frozen.objective]} · {formatDateTime(frozen.confirmedAt)} · {frozen.source} · {frozen.version} ·
            Bản sinh {frozen.revision}
          </p>
          <p>
            {roles.map((r) => r + " · " + name(frozen.option.starters[r])).join(" / ")} · Dự bị{" "}
            {name(frozen.option.bench)}
          </p>
        </section>
      )}
      {selected && (
        <section className="panel stack">
          <h2>So sánh đội hình</h2>
          <p>
            {options.length} phương án hợp lệ · Bằng chứng {ctx.source} · {formatDateTime(ctx.asOf)}
          </p>
          <div className="slots">
            {objectives.map((o) => {
              const best = ranked(options, o)[0];
              return (
                <div key={o}>
                  <strong>{objectiveLabels[o]}</strong>
                  <p>
                    {best.ratings[o].score === null
                      ? "Chưa đủ bằng chứng để xếp hạng"
                      : fmt(best.ratings[o].score) + " điểm · " + describe(best)}
                  </p>
                </div>
              );
            })}
          </div>
          <label>
            Mục tiêu so sánh
            <select
              value={goal}
              onChange={(e) => {
                setGoal(e.target.value as Objective);
                setChosen("");
              }}
            >
              {objectives.map((o) => (
                <option key={o} value={o}>
                  {objectiveLabels[o]}
                </option>
              ))}
            </select>
          </label>
          {!frozen && (
            <label>
              Phương án đang xem
              <select value={selected.id} onChange={(e) => setChosen(e.target.value)}>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {describe(o)} · {o.ratings[goal].score === null ? "Chưa xếp hạng" : fmt(o.ratings[goal].score)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Phương án đối chiếu
            <select value={baseline.id} onChange={(e) => setBase(e.target.value)}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {describe(o)}
                </option>
              ))}
            </select>
          </label>
          <p>
            {roles.map((r) => r + " · " + name(selected.starters[r])).join(" / ")} · Dự bị {name(selected.bench)}
          </p>
          <p>
            {fmt(selected.ratings[goal].score)} · Độ phủ {fmt(selected.ratings[goal].coverage * 100)}% · Tin cậy{" "}
            {selected.confidence}
            {" · "}
            {selected.profileCount}/5 hồ sơ có ít nhất 5 trận có điểm · {selected.observedPairs}/10 cặp có điểm
            quan sát
          </p>
          {selected.ratings[goal].score === null && (
            <p className="flex-role">Chưa đủ bằng chứng để xếp hạng. HLV có thể chọn thủ công.</p>
          )}
          <div className="lineup-scroll">
            <table>
              <caption>Chênh lệch so với phương án đối chiếu</caption>
              <thead>
                <tr>
                  <th>Thành phần</th>
                  <th>Điểm</th>
                  <th>Trọng số</th>
                  <th>Độ phủ</th>
                  <th>Chênh lệch</th>
                </tr>
              </thead>
              <tbody>
                {dimensions.map((d) => (
                  <tr key={d}>
                    <th>{dimLabels[d]}</th>
                    <td>{fmt(selected.dimensions[d].score)}</td>
                    <td>{ctx.weights.objectives[goal][d]}%</td>
                    <td>{fmt(selected.dimensions[d].coverage * 100)}%</td>
                    <td>{fmt(diff!.dimensions[d])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Cuối trận · {fmt(selected.late.score)} · Chênh lệch mục tiêu {objectiveLabels[goal]} ·{" "}
            {fmt(diff!.objectives[goal])}
          </p>
          <details>
            <summary>Bằng chứng của năm vị trí và mười cặp</summary>
            {roles.map((r) => {
              const m = ctx.members.find((m) => m.id === selected.starters[r])!,
                p = m.profiles[r];
              return (
                <p key={r}>
                  {r} · {m.name} ·{" "}
                  {p
                    ? p.valid + "/" + p.sample + " trận có điểm · " + p.version + " · " + formatDateTime(p.asOf)
                    : "Chưa có hồ sơ phù hợp"}
                </p>
              );
            })}
            {selected.pairKeys.map((k) => {
              const p = ctx.pairs[k];
              return (
                <p key={k}>
                  {p.roleA} × {p.roleB} · {p.label} · {fmt(p.combined)} · {p.games} trận chung
                </p>
              );
            })}
          </details>
          {!frozen && (
            <button
              disabled={busy}
              onClick={() =>
                post("lineups/" + selected.id + "/confirm", { expectedRevision: prep!.revision, objective: goal })
              }
            >
              Xác nhận đội hình này
            </button>
          )}
        </section>
      )}
    </div>
  );
}
