import { formatDateTime } from "@/lib/datetime";
import type { DraftView } from "@/modules/drafts/service";
import { draftAdvice, type AdviceContext, type Suggestion } from "@/engines/draft/advice";
import { tagVersion } from "@/config/draft-advice";
import { CompositionView } from "@/components/draft-composition";
type AdviceAction = { busy: boolean; onPlay: (championId: number) => void };
function Ranking({ rows, kind, busy, onPlay }: { rows: Suggestion[]; kind: string } & AdviceAction) {
  return (
    <ol className="advice-ranking">
      {rows.slice(0, 5).map((r) => (
        <li key={r.id + "-" + r.role}>
          <strong>
            {r.name} · {r.role} · {r.player}
          </strong>{" "}
          <span>{r.score.toFixed(1)} điểm</span>
          <p>
            {r.reason} · Độ phủ trọng số {r.coverage}%
          </p>
          <button disabled={busy} onClick={() => onPlay(r.id)}>
            {kind === "PICK" ? "Chọn" : "Cấm"} gợi ý {r.name} · {r.role}
          </button>
          <details>
            <summary>Cơ sở tính điểm</summary>
            {r.basis.map((b) => (
              <p key={b}>{b}</p>
            ))}
            {r.parts.map((p) => (
              <p key={p.label}>
                {p.label} · {p.value === null ? "chưa có dữ liệu" : p.value.toFixed(1) + " điểm"} · trọng số{" "}
                {p.weight}%
              </p>
            ))}
            {r.parts.some((p) => p.label === "Đe dọa") && (
              <p>
                Chi phí cấm tướng đội nhà dùng ·{" "}
                {r.cost === null ? "thiếu mẫu" : r.cost.toFixed(1) + " điểm trừ"}
              </p>
            )}
          </details>
        </li>
      ))}
    </ol>
  );
}
export function AdvicePanel({
  draft,
  context,
  busy,
  onPlay,
}: { draft: DraftView; context: AdviceContext } & AdviceAction) {
  const { analysis, picks, bans, turn, version } = draftAdvice(draft, context);
  return (
    <section className="panel stack" aria-label="Phân tích draft">
      <h2>Phân tích draft</h2>
      {turn &&
        !draft.series?.invalidated &&
        (turn.side !== draft.ownSide ? (
          <p>Đang đến lượt đối thủ.</p>
        ) : (
          <div>
            <h3>{turn.kind === "PICK" ? "Smart Pick" : "Must-Ban"}</h3>
            {picks.length + bans.length ? (
              <Ranking
                rows={turn.kind === "PICK" ? picks : bans}
                kind={turn.kind}
                busy={busy}
                onPlay={onPlay}
              />
            ) : (
              <p>
                {turn.kind === "PICK"
                  ? "Chưa có cặp tướng và vai trò đủ bằng chứng cho lượt này."
                  : "Chưa có bằng chứng đối thủ phù hợp cho một lượt cấm khả dụng."}
              </p>
            )}
          </div>
        ))}
      {turn?.kind === "BAN" && turn.side === draft.ownSide && context.scoutingUse !== "COMPARABLE" && (
        <p>
          {
            {
              MISSING: "Hồ sơ chưa gắn báo cáo scouting.",
              SOURCE_MISMATCH: "Nguồn scouting khác nguồn đội hình.",
              PATCH_MISMATCH: "Bộ lọc patch của hai đội khác nhau.",
              LEGACY_RIOT: "Báo cáo Riot cần xác minh lại danh tính.",
            }[context.scoutingUse]
          }
        </p>
      )}
      <details>
        <summary>Thành phần hai đội</summary>
        <CompositionView title="Đội nhà" team={analysis.own} />
        <CompositionView title="Đối thủ" team={analysis.enemy} />
        {analysis.notes.map((n) => (
          <p key={n.id}>
            {n.id} · {n.text}
          </p>
        ))}
      </details>
      <small>
        {version} · Nhãn biên tập {tagVersion} · {context.source} · {context.queue===440?"Linh hoạt":"Solo/Duo"} · Patch dữ liệu{" "}
        {context.patch ?? "tất cả"} · Đội nhà {formatDateTime(context.asOf)}
        {context.scoutingAt && " · Đối thủ " + formatDateTime(context.scoutingAt)}. Điểm gợi ý dùng các thành phần có dữ liệu.
      </small>
    </section>
  );
}
