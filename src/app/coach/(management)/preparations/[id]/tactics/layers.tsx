import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { roles } from "@/config/player-analytics";
import type { TacticalView } from "@/modules/tactics/service";
import type { RuleMatch } from "@/engines/tactics/types";
import { CompositionView } from "@/components/draft-composition";
const confidence = { INSUFFICIENT: "Chưa đủ mẫu", LOW: "Thấp", MEDIUM: "Trung bình", HIGH: "Cao" };
const focus = {
  TOP: "Cánh trên",
  BOT: "Cánh dưới",
  RIVER: "Sông và mục tiêu",
  TEMPO: "Nhịp đầu trận",
  SCALE: "Giữ tài nguyên",
  BALANCED: "Cân bằng",
};
const sourceStatus = {
  MISSING: "Chưa chốt báo cáo đối thủ.",
  COMPARABLE: "Cùng nguồn và bộ lọc patch với đội nhà.",
  SOURCE_MISMATCH: "Hai bản khác nguồn. Luật chỉ dùng bằng chứng đội nhà.",
  PATCH_MISMATCH: "Hai bộ lọc patch khác nhau. Luật chỉ dùng bằng chứng đội nhà.",
  LEGACY_RIOT: "Bản Riot cũ chưa xác minh danh tính. Luật chỉ dùng bằng chứng đội nhà.",
};
function Rule({ rule: r }: { rule: RuleMatch }) {
  return (
    <div className="item">
      <strong>
        {r.id} · {r.action}
      </strong>
      <p>{r.required}</p>
      <p>{r.evidence.join(" · ")}</p>
      <p>Điều kiện · {r.condition}</p>
      <p>Phương án dự phòng · {r.fallback}</p>
      <small>
        Tin cậy · {confidence[r.confidence]}
        {r.sample !== null && ` · Tín hiệu có mẫu nhỏ nhất gồm ${r.sample} trận`}
      </small>
    </div>
  );
}
export function Layers({ view, expanded = false }: { view: TacticalView; expanded?: boolean }) {
  const { generated: p, edits } = view,
    h = p.home,
    enemy = p.opponent;
  return (
    <>
      <section className="panel stack">
        <h2>Lớp 1 · Đội hình nhà</h2>
        <p>
          {h.source} · {h.queue===440?"Linh hoạt":"Solo/Duo"} · Patch {h.patch ?? "tất cả"} · Tối đa {h.limit} trận · {h.lineupVersion} ·{" "}
          {formatDateTime(h.asOf)}
        </p>
        {h.flexEvidence&&<div className="item"><strong>Cơ sở chốt đội hình · Flex</strong>
         <p>{h.flexEvidence.games} trận chung của cả5 người · {h.flexEvidence.wins} thắng / {h.flexEvidence.losses} thua</p>
         {h.coachNote&&<p>Quyết định HLV · {h.coachNote}</p>}
        </div>}
        <p>Điểm mạnh · {h.strengths.join(" · ") || "Chưa có chỉ số đạt ngưỡng."}</p>
        <p>Điểm yếu · {h.weaknesses.join(" · ") || "Chưa có chỉ số đạt ngưỡng."}</p>
        <h3>
          {h.composition.stage === "POTENTIAL"
            ? "Bể tướng tiềm năng trước draft"
            : "Tướng đã xác nhận theo vai trò"}
        </h3>
        {h.composition.stage === "CONFIRMED" && h.composition.draft.opponentPicks && (
          <p>
            Tướng đối thủ đã chọn · {h.composition.draft.opponentPicks.map((id) => "#" + id).join(", ")} ·{" "}
            <Link
              href={"/coach/preparations/" + p.preparationId + "/drafts?draft=" + h.composition.draft.draftId}
            >
              Xem bản cấm/chọn đã chốt
            </Link>
          </p>
        )}
        {p.analysis && (
          <>
            <CompositionView title="Thành phần đội nhà" team={p.analysis.own} />
            <CompositionView title="Thành phần đối thủ" team={p.analysis.enemy} />
          </>
        )}
        {roles.map((r) => {
          const m = h.starters[r],
            e = m.profile;
          return (
            <details open={expanded || undefined} key={r}>
              <summary>
                {r} · {m.name}
              </summary>
              <p>
                {h.composition.stage === "CONFIRMED"
                  ? "Tướng đã chọn · nhà #" +
                    h.composition.draft.own[r] +
                    " · đối thủ " +
                    (h.composition.draft.opponent[r]
                      ? "#" + h.composition.draft.opponent[r]
                      : "chưa rõ vai trò")
                  : e?.championPool?.length
                    ? e.championPool.map((c) => c.name + " (" + c.games + ")").join(", ")
                    : "Bản chốt chưa có mẫu tướng."}
              </p>
              <p>
                {e
                  ? `Tin cậy ${confidence[e.confidence]} · ${e.valid}/${e.sample} trận có điểm · độ phủ ${Math.round(100 * e.coverage)}%`
                  : "Chưa có hồ sơ theo vai trò."}
              </p>
              {e && (
                <p>
                  Đầu / giữa / cuối ·{" "}
                  {[e.signals.early, e.mid, e.signals.late]
                    .map((s) => (s.score ?? "thiếu") + " (" + s.games + " trận)")
                    .join(" / ")}
                </p>
              )}
            </details>
          );
        })}
        {h.pairs.length>0&&<details open={expanded || undefined}>
          <summary>Bằng chứng phối hợp của mười cặp</summary>
          {h.pairs.map((pair) => (
            <p key={pair.a + pair.b}>
              {pair.roleA}–{pair.roleB} · {pair.games} trận cùng vai trò · {pair.label} · quan sát{" "}
              {pair.observed ?? "chưa đủ dữ liệu"}
            </p>
          ))}
        </details>}
      </section>
      <section className="panel stack">
        <h2>Lớp 2 · Đối thủ</h2>
        <p>{sourceStatus[p.scoutingUse]}</p>
        {h.queue===440&&enemy&&<p className="muted">Đội nhà dùng dữ liệu Flex. Khuynh hướng cá nhân đối thủ từ Solo/Duo được trình bày riêng; không coi đó là bằng chứng phối hợp cả đội.</p>}
        {enemy && (
          <>
            <p>
              {enemy.name} · {enemy.filters.source} · Patch {enemy.filters.patch ?? "tất cả"} · {formatDateTime(enemy.asOf)}
            </p>
            <p>
              Flex · {enemy.team.games.length} trận đủ năm người cùng bên ·{" "}
              {enemy.team.results.total > 0
                ? `Thắng ${enemy.team.results.count}/${enemy.team.results.total} trận biết kết quả`
                : "Chưa có trận biết kết quả"}{" "}
              · Tin cậy {confidence[enemy.team.confidence]}
            </p>
            {enemy.players.map((m) => (
              <details open={expanded || undefined} key={m.id}>
                <summary>
                  {m.name} · {m.declaredRole ?? "Chưa rõ vai trò"}
                </summary>
                {!m.roles.length && <p>Chưa có bằng chứng cá nhân.</p>}
                {m.roles.map((r) => (
                  <div key={r.role}>
                    <p>
                      {r.role} · Solo/Duo · {r.sample} trận · {confidence[r.confidence]} · độ phủ{" "}
                      {Math.round(r.coverage * 100)}%
                    </p>
                    <p>
                      GD15 trung vị {r.medianGd15 ?? "thiếu"} · âm {r.deficit.count}/{r.deficit.total} · chết
                      sớm {r.deaths.count}/{r.deaths.total}
                    </p>
                    <p>
                      Giả thuyết tài nguyên ·{" "}
                      {r.hypothesis === "CARRY"
                        ? "Chủ lực"
                        : r.hypothesis === "WEAK_SIDE"
                          ? "Cánh ít tài nguyên"
                          : "Chưa đủ bằng chứng"}
                    </p>
                    <p>
                      Tướng đe dọa ·{" "}
                      {r.threats
                        .filter((c) => c.threat !== null)
                        .slice(0, 3)
                        .map((c) => c.name + " (" + c.games + " trận)")
                        .join(", ") || "Chưa đủ bằng chứng"}
                    </p>
                  </div>
                ))}
              </details>
            ))}
            <Link
              href={
                "/coach/teams/" +
                enemy.opponentId +
                "/scouting?report=" +
                p.scoutingId +
                "&prep=" +
                p.preparationId
              }
            >
              Xem bằng chứng scouting đã dùng
            </Link>
          </>
        )}
      </section>
      <section className="panel stack">
        <h2>Lớp 3 · Chiến lược</h2>
        <p>
          Hướng chính · {focus[p.strategy.primary.focus]} · Luật thử nghiệm {p.version}
        </p>
        <Rule rule={p.strategy.primary} />
        {p.analysis?.notes.map((n) => (
          <p key={n.id + n.role}>
            {n.id} · {n.text}
          </p>
        ))}
        {edits.strategy && (
          <p>
            <strong>HLV chọn</strong> · {edits.strategy}
          </p>
        )}
        {p.strategy.secondary.map((r) => (
          <Rule key={r.id} rule={r} />
        ))}
        {p.strategy.alternatives.length > 0 && (
          <details open={expanded || undefined}>
            <summary>Luật phù hợp chưa được chọn</summary>
            <p>Thứ tự xét theo độ tin cậy, mẫu nhỏ nhất, độ phù hợp, ưu tiên và mã luật.</p>
            {p.strategy.alternatives.map((r) => (
              <Rule key={r.id} rule={r} />
            ))}
          </details>
        )}
      </section>
      <section className="panel stack">
        <h2>Lớp 4 · Nhiệm vụ theo vai trò</h2>
        <div className="role-tasks">
          {roles.map((r) => (
            <article key={r} className="item">
              <h3>
                {r} · {h.starters[r].name}
              </h3>
              <p>Đề xuất · {p.tasks[r].action}</p>
              <p>Cơ sở · {p.tasks[r].reason}</p>
              <p>Điều kiện · {p.tasks[r].condition}</p>
              <p>Dự phòng · {p.tasks[r].fallback}</p>
              {edits.roles[r] && (
                <p>
                  <strong>HLV chọn</strong> · {edits.roles[r]}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
