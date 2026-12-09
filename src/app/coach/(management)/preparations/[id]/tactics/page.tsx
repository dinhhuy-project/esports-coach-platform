import Link from "next/link";
import { notFound } from "next/navigation";
import { roles } from "@/config/player-analytics";
import { getDb } from "@/lib/db";
import { ownedPage } from "../../../access";
import { TacticalService, type TacticalView } from "@/modules/tactics/service";
import { revisionQuery } from "@/modules/tactics/contracts";
import type { RuleMatch } from "@/engines/tactics/types";
import { TacticalActions } from "./actions";
import "./tactics.css";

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
function Layers({ view }: { view: TacticalView }) {
  const { generated: p, edits } = view,
    h = p.home,
    enemy = p.opponent;
  return (
    <>
      <section className="panel stack">
        <h2>Lớp 1 · Đội hình nhà</h2>
        <p>
          {h.source} · Solo/Duo · Patch {h.patch ?? "tất cả"} · Tối đa {h.limit} trận · {h.lineupVersion} ·{" "}
          {h.asOf}
        </p>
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
        {roles.map((r) => {
          const m = h.starters[r],
            e = m.profile;
          return (
            <details key={r}>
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
        <details>
          <summary>Bằng chứng phối hợp của mười cặp</summary>
          {h.pairs.map((pair) => (
            <p key={pair.a + pair.b}>
              {pair.roleA}–{pair.roleB} · {pair.games} trận cùng vai trò · {pair.label} · quan sát{" "}
              {pair.observed ?? "chưa đủ dữ liệu"}
            </p>
          ))}
        </details>
      </section>
      <section className="panel stack">
        <h2>Lớp 2 · Đối thủ</h2>
        <p>{sourceStatus[p.scoutingUse]}</p>
        {enemy && (
          <>
            <p>
              {enemy.name} · {enemy.filters.source} · Patch {enemy.filters.patch ?? "tất cả"} · {enemy.asOf}
            </p>
            <p>
              Flex · {enemy.team.games.length} trận đủ năm người cùng bên ·{" "}
              {enemy.team.results.total > 0
                ? `Thắng ${enemy.team.results.count}/${enemy.team.results.total} trận biết kết quả`
                : "Chưa có trận biết kết quả"}{" "}
              · Tin cậy {confidence[enemy.team.confidence]}
            </p>
            {enemy.players.map((m) => (
              <details key={m.id}>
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
        {edits.strategy && (
          <p>
            <strong>HLV chọn</strong> · {edits.strategy}
          </p>
        )}
        {p.strategy.secondary.map((r) => (
          <Rule key={r.id} rule={r} />
        ))}
        {p.strategy.alternatives.length > 0 && (
          <details>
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
export default async function TacticsPage({
  params,
  searchParams,
}: PageProps<"/coach/preparations/[id]/tactics">) {
  const { id } = await params,
    requested = (await searchParams).revision;
  const parsed = revisionQuery.optional().safeParse(requested);
  if (!parsed.success) notFound();
  const data = await ownedPage(id, (owner, key) =>
    new TacticalService(getDb()).read(owner, key, parsed.data),
  );
  const p = data.plan,
    url = "/coach/preparations/" + id + "/tactics";
  return (
    <div className="tactics stack">
      <header>
        <Link href={"/coach/teams/" + data.teamId + "/lineups?prep=" + id}>← Hồ sơ đội hình</Link>
        <h1>Kế hoạch chiến thuật</h1>
        {data.selectedId && <Link href={"/coach/preparations/" + id + "/drafts"}>Mở Draft Studio</Link>}
      </header>
      {p && (
        <>
          <section className="panel">
            <h2>
              Phiên bản {p.revision} · {p.finalized ? "Đã chốt" : "Bản nháp"}
            </h2>
            <p>
              Lưu lúc {p.createdAt} · Sinh lúc {p.generated.generatedAt} UTC
            </p>
            <nav className="row">
              {p.revision > 1 && <Link href={url + "?revision=" + (p.revision - 1)}>Phiên bản trước</Link>}
              {requested && <Link href={url}>Phiên bản hiện tại</Link>}
            </nav>
          </section>
          {data.invalidated && (
            <p role="status">
              Bản lịch sử · Draft nguồn đã mất hiệu lực sau khi cập nhật ván {data.invalidated.changedGame}.
            </p>
          )}
          <Layers view={p} />
        </>
      )}
      {!data.selectedId ? (
        <p className="panel">Hãy chốt đội hình trong hồ sơ trước khi sinh chiến thuật.</p>
      ) : (
        !requested && (
          <TacticalActions
            key={p?.revision ?? 0}
            id={id}
            revision={p?.revision ?? 0}
            finalized={Boolean(p?.finalized || data.invalidated)}
            edits={p?.edits ?? { roles: {} }}
          />
        )
      )}
    </div>
  );
}
