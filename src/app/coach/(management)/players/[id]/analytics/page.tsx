import Link from "next/link";
import { notFound } from "next/navigation";
import { roles, components, phases, radarAxes, settings } from "@/config/player-analytics";
import { getDb } from "@/lib/db";
import { AnalyticsService } from "@/modules/analytics/service";
import { profileQuery } from "@/modules/analytics/contracts";
import { readPlayer } from "@/modules/players/service";
import { ownedPage, pageCoach } from "../../../access";
import { Recalculate, CoachCategory } from "./actions";
import { StyleRadar } from "./radar";
import "./analytics.css";

const labels = {
  aggression: "Giao tranh",
  combat: "Giao tranh",
  economy: "Kinh tế",
  damage: "Sát thương",
  lane: "Kiểm soát đầu trận",
  vision: "Tầm nhìn",
  objectives: "Mục tiêu",
  survival: "Sinh tồn",
  early: "Đầu trận",
  mid: "Giữa trận",
  late: "Cuối trận",
};
const metricNames: Record<string, string> = {
  kp: "KP",
  kda: "KDA",
  gpm: "Vàng/phút",
  cspm: "Lính/phút",
  dpm: "Sát thương/phút",
  share: "Tỷ trọng sát thương",
  gd15: "Chênh vàng phút 15",
  xp15: "Chênh XP phút 15",
  cs15: "Chênh lính phút 15",
  earlyKp: "KP đầu trận",
  earlyObjectives: "Tham gia mục tiêu đầu trận",
  vpm: "Tầm nhìn/phút",
  wardsPm: "Mắt cắm/phút",
  objectives: "Tham gia mục tiêu",
  deathsPm: "Chết/phút (đảo chiều)",
};
const confidence = { INSUFFICIENT: "Chưa đủ bằng chứng", LOW: "Thấp", MEDIUM: "Trung bình", HIGH: "Cao" };
const number = (n: number | null, digits = 1) =>
  n === null ? "Chưa đủ dữ liệu" : n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const pct = (n: number | null) => (n === null ? "Chưa rõ" : number(n * 100) + "%");
const date = (iso: string) => iso.slice(0, 10);
export default async function PlayerAnalytics({
  params,
  searchParams,
}: PageProps<"/coach/players/[id]/analytics">) {
  const { id } = await params;
  const query = profileQuery.safeParse(await searchParams);
  if (!query.success) notFound();
  const player = await ownedPage(id, readPlayer),
    coach = await pageCoach();
  const { source, page } = query.data;
  const role = query.data.role ?? player.rosters[0]?.primaryRole ?? "TOP";
  const {
    profiles: [p],
  } = await new AnalyticsService(getDb()).read(coach.id, id, source, role, page);
  const url = (r: string, n = 1, s: string = source) =>
    "?" + new URLSearchParams({ role: r, source: s, page: String(n) }).toString();
  const points = p
    ? radarAxes.flatMap((k) => (p.radar[k].score === null ? [] : [{ label: k === "lane" ? "Đầu trận" : labels[k], score: p.radar[k].score }]))
    : [];
  return (
    <div className="analysis stack">
      <header>
        <Link href={"/coach/players/" + id}>← Hồ sơ cầu thủ</Link>
        <p className="team-type">Phân tích cầu thủ · Solo/Duo</p>
        <h1>{player.displayName}</h1>
        <p>
          {player.gameName}#{player.tagLine} · {player.platform} ·{" "}
          {player.soloRank?.entry
            ? player.soloRank.entry.tier + " " + player.soloRank.entry.rank
            : player.soloRank
              ? "Chưa xếp hạng"
              : "Chưa đồng bộ hạng"}
        </p>
      </header>
      <section className="panel">
        <h2>Cửa sổ phân tích</h2>
        <Recalculate
          key={[source, p?.limit, p?.patch].join("/")}
          id={id}
          source={source}
          role={role}
          patch={p?.patch ?? null}
          limit={p?.limit ?? 50}
        />
        <p className="source-links">
          Hồ sơ đã lưu{" "}
          <Link aria-current={source === "RIOT" ? "page" : undefined} href={url(role, 1, "RIOT")}>
            Riot
          </Link>
          <Link aria-current={source === "DEMO" ? "page" : undefined} href={url(role, 1, "DEMO")}>
            DEMO
          </Link>
        </p>
      </section>
      <nav aria-label="Vai trò phân tích" className="analysis-roles">
        {roles.map((r) => (
          <Link key={r} href={url(r)} aria-current={role === r ? "page" : undefined}>
            {r}
          </Link>
        ))}
      </nav>
      {!p ? (
        <section className="panel">
          <h2>Chưa có hồ sơ {role}</h2>
          <p>Chọn nguồn và tính hồ sơ từ các trận đã nhập.</p>
        </section>
      ) : (
        <>
          <section className="panel">
            <div className="row">
              <h2>Hiệu suất · {role}</h2>
              <span className={source === "DEMO" ? "demo" : "team-type"}>
                {source} · Queue {p.queueId}
              </span>
            </div>
            <div className="score-grid">
              <div>
                <small>Performance</small>
                <strong>{number(p.performance)}</strong>
              </div>
              <div>
                <small>Độ ổn định</small>
                <strong>{number(p.consistency)}</strong>
              </div>
              <div>
                <small>Độ phủ chỉ số</small>
                <strong>{pct(p.coverage)}</strong>
              </div>
            </div>
            <p>
              {p.sample} trận đúng vai trò · {p.valid} trận có điểm · Cỡ mẫu hiệu dụng {number(p.effectiveSample)}{" "}
              · Độ tin cậy {confidence[p.confidence]}
            </p>
            <p className="muted">
              Tối đa {p.limit} trận đã kết thúc · Patch {p.patch ?? (p.patches.join(", ") || "tất cả")} · Bán rã{" "}
              {p.halfLifeDays} ngày
            </p>
            {p.windowStart && p.windowEnd && (
              <p className="muted">
                Thời gian mẫu {date(p.windowStart)} đến {date(p.windowEnd)} UTC
              </p>
            )}
            <p className="muted">
              {p.version} · Tính đến <time dateTime={p.asOf}>{p.asOf}</time> (UTC)
            </p>
            {!p.sample && <p>Chưa có trận phù hợp với vai trò và bộ lọc này.</p>}
            {p.valid < 5 && <p>Độ ổn định cần ít nhất 5 trận có điểm trong cùng vai trò.</p>}
          </section>
          <div className="analysis-columns">
            <section className="panel">
              <h2>Phong cách theo vai trò</h2>
              {points.length === 5 ? (
                <StyleRadar points={points} />
              ) : (
                <p className="muted">Radar còn thiếu trục có bằng chứng.</p>
              )}
              {radarAxes.map((k) => (
                <div className="analysis-line" key={k}>
                  <span>{labels[k]}</span>
                  <span>
                    {number(p.radar[k].score)} · {p.radar[k].games} trận
                  </span>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>Điểm theo giai đoạn</h2>
              {phases.map((k, i) => (
                <div className="phase" key={k}>
                  <div className="row">
                    <strong>{labels[k]}</strong>
                    <span>{number(p.phases[k].score)}</span>
                  </div>
                  {p.phases[k].score !== null && (
                    <meter aria-label={labels[k]} value={p.phases[k].score} min={0} max={100} />
                  )}
                  <small>
                    {["Trước phút 15", "Từ phút 15 đến trước phút 25", "Từ phút 25"][i]} · {p.phases[k].games} trận
                    có bằng chứng
                  </small>
                </div>
              ))}
              <details>
                <summary>Cách tính điểm</summary>
                <p>
                  Ngưỡng tham chiếu thử nghiệm theo vai trò. Performance cần độ phủ từ 60% và có thành phần{" "}
                  {labels[settings[role].core].toLowerCase()}. Điểm giai đoạn dùng biến động vàng và KP từ
                  timeline.
                </p>
                {components.map((k) => (
                  <div className="analysis-line" key={k}>
                    <span>
                      {labels[k]} · {settings[role].weights[k]}%
                    </span>
                    <span>
                      {number(p.components[k].score)} · {p.components[k].games} trận
                    </span>
                  </div>
                ))}
              </details>
            </section>
          </div>
          <section className="panel">
            <h2>Bể tướng · {role}</h2>
            {!p.pool.length && <p>Chưa có tướng trong mẫu.</p>}
            {p.pool.map((c) => (
              <article className="item" key={c.id}>
                <div className="row">
                  <strong>{c.name}</strong>
                  <span>{c.decision?.category ?? c.category ?? "Chưa phân loại"}</span>
                </div>
                <p>
                  {c.games} trận · Tỷ lệ chọn {pct(c.pickRate)} · Hiệu suất {number(c.performance)} (
                  {c.scoredGames} trận có điểm)
                </p>
                <p className="muted">
                  {c.wins}/{c.knownResults} kết quả xác định là thắng · Tỷ lệ thắng {pct(c.winRate)} · Sau hiệu
                  chỉnh {pct(c.adjustedWinRate)} · Lần cuối {date(c.lastPlayed)} UTC
                </p>
                {c.oneTrick && (
                  <p className="flex-role">
                    Có dấu hiệu chuyên một tướng · hơn {number(c.relativeGap)} điểm so với {c.peerGames} trận có điểm trên các tướng khác.
                  </p>
                )}
                {!c.category && <p>Thiếu trận có điểm để phân loại.</p>}
                {c.decision && (
                  <p>
                    HLV · {c.decision.reason} · {date(c.decision.changedAt)} UTC · Phân loại tự động{" "}
                    {c.category ?? "chưa đủ dữ liệu"}
                  </p>
                )}
                <CoachCategory
                  id={id}
                  role={role}
                  source={source}
                  championId={c.id}
                  current={c.decision?.category ?? null}
                />
              </article>
            ))}
          </section>
          <section className="panel">
            <h2>Lịch sử và bằng chứng</h2>
            {!p.history.length && <p>Trang này chưa có trận.</p>}
            {p.history.map((g) => (
              <details className="item" key={g.id}>
                <summary>
                  {g.championName} · {date(g.playedAt)} · {g.id}
                </summary>
                <p>
                  {g.win === null ? "Chưa rõ kết quả" : g.win ? "Thắng" : "Thua"} · {g.duration} giây · Patch{" "}
                  {g.patch} · {g.timeline ? "Có timeline" : "Thiếu timeline"}
                </p>
                <p>
                  Hiệu suất {number(g.score)} · Độ phủ {pct(g.coverage)} · Trọng số gần đây {number(g.weight, 3)}
                </p>
                <p>{phases.map((k) => labels[k] + " " + number(g.phases[k])).join(" · ")}</p>
                {g.metrics.map((m) => (
                  <div className="analysis-line" key={m.metric}>
                    <span>
                      {metricNames[m.metric]} · {number(m.raw, 3)}
                    </span>
                    <small>
                      Ngưỡng {m.lower} đến {m.upper} · {number(m.score)} điểm · trọng số {pct(m.weight)}
                    </small>
                  </div>
                ))}
              </details>
            ))}
            {p.pages > 1 && (
              <nav className="pager" aria-label="Trang lịch sử">
                {page > 1 && <Link href={url(role, page - 1)}>Trang trước</Link>}
                <span>
                  Trang {page} / {p.pages}
                </span>
                {page < p.pages && <Link href={url(role, page + 1)}>Trang sau</Link>}
              </nav>
            )}
          </section>
        </>
      )}
    </div>
  );
}
