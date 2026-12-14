import { z } from "zod";
import { BackButton } from "../../../back-button";
import { resourceOwner } from "@/modules/auth/authorization";
import { InfoTip } from "./info-tip";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { notFound } from "next/navigation";
import { roles, components, phases, radarAxes, settings } from "@/config/player-analytics";
import { getDb } from "@/lib/db";
import { AnalyticsService } from "@/modules/analytics/service";
import { profileQuery } from "@/modules/analytics/contracts";
import { readPlayer } from "@/modules/players/service";
import { ownedPage, pageCoach } from "../../../access";
import { CoachCategory } from "./actions";
import { ChampionTable } from "./champion-table";
import { ChampionPortrait } from "./champion-portrait";
import { PerformanceCard } from "./performance-card";
import { MasteryCard } from "./mastery-card";
import { QueueOverview } from "./queue-overview";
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
const date = formatDateTime;
export default async function PlayerAnalytics({
  params,
  searchParams,
}: PageProps<"/coach/players/[id]/analytics">) {
  const { id } = await params;
  const search = await searchParams;
  const origin = z.uuid().safeParse(search.fromTeam);
  const fromTeam = origin.success ? origin.data : null;
  const originQuery = fromTeam ? "&fromTeam=" + fromTeam : "";
  const filters = { ...search };
  delete filters.fromTeam; // Navigation context is separate from the strict analytics filters.
  const query = profileQuery.safeParse(filters);
  if (!query.success) notFound();
  const player = await ownedPage(id, readPlayer, "player"),
    coach = await pageCoach();
  const playerOwner = await resourceOwner(coach, "player", id, "read");
  const canEdit = await resourceOwner(coach,"player",id,"write").then(()=>true,()=>false);
  const { source, page, queueId } = query.data;
  const role = query.data.role ?? player.rosters[0]?.primaryRole ?? "TOP";
  const {
    profiles: [p], overview,
  } = await new AnalyticsService(getDb()).read(playerOwner, id, source, role, page, queueId);
  const url = (r: string, n = 1, s: string = source, queue = queueId) =>
    "?" + new URLSearchParams({ role: r, source: s, page: String(n), queueId: String(queue) }).toString() + originQuery;
  const points = radarAxes.map((k) => ({
    label: k === "lane" ? "Đầu trận" : labels[k],
    score: p?.radar[k].score ?? null,
  }));
  return (
    <div className="analysis stack">
      <header><BackButton href={"/coach/players/" + id + "?queueId=" + queueId + originQuery} />
        <p className="team-type">Phân tích tuyển thủ</p>
        <h1>{player.displayName}</h1>
        <p>
          {player.gameName}#{player.tagLine} · {player.platform}
        </p>
      </header>
      <nav className="analysis-roles queue-nav" aria-label="Hàng chờ xếp hạng">
        {([420, 440] as const).map((queue) => <Link scroll={false} key={queue} href={url(role, 1, source, queue)}
          aria-current={queue === queueId ? "page" : undefined}>
          {queue === 420 ? "Xếp hạng Đơn/Đôi" : "Xếp hạng Linh hoạt"}
        </Link>)}
      </nav>
      <QueueOverview player={player} source={source} data={overview} />
      <nav aria-label="Vai trò phân tích" className="analysis-roles">
        {roles.map((r) => (
          <Link scroll={false} key={r} href={url(r)} aria-current={role === r ? "page" : undefined}>
            {r}
          </Link>
        ))}
      </nav>
      <div className="analytics-overview-pair">
        <div className="analytics-side-stack">
          {overview.games > 0 && <PerformanceCard data={overview} />}
      <section className="panel role-style-card">
        <h2 aria-label="Phong cách theo vai trò">Phong cách theo vai trò <InfoTip label="Phong cách theo vai trò">Điểm theo vai trò trên năm trục, tính từ mẫu trận hiện tại. Trục thiếu bằng chứng giữ trạng thái chưa có dữ liệu; vùng xanh nối các trục có điểm.</InfoTip></h2>
        <details><summary>Cách tính Mục tiêu</summary>
          <p>Tỷ lệ kết liễu hoặc hỗ trợ trên các sự kiện mục tiêu của đội có thể xác định đóng góp.
            Các sự kiện thiếu danh sách hỗ trợ và do đồng đội kết liễu được bỏ khỏi mẫu số.</p>
          <p>Chỉ số phản ánh phần sự kiện quan sát được trong mẫu trận.</p>
        </details>
        <StyleRadar points={points} />
        {radarAxes.map((k) => <div className="analysis-line" key={k}>
          <span>{labels[k]}</span>
          <span>{p?.radar[k].score == null ? "Chưa có dữ liệu" : number(p.radar[k].score) + " · " + p.radar[k].games + " trận"}</span>
        </div>)}
      </section>

        </div>
        <div className="analytics-side-stack">
      {source === "RIOT" && <MasteryCard id={id} profile={player.riotProfile} linked={Boolean(player.puuid)} queueId={queueId} />}

      {!p || !p.sample ? (
        <section className="panel">
          <h2>Chưa có hồ sơ {role}</h2>
          {p && <p>Chưa có trận phù hợp với vai trò và bộ lọc này.</p>}
          <p>Để cập nhật dữ liệu phân tích, mở <Link href={"/coach/players/" + id + "?queueId=" + queueId + originQuery}>hồ sơ cầu thủ</Link> và đồng bộ hàng chờ đang xem.</p>
        </section>
      ) : (
        <>
          <section className="panel role-performance-card" aria-label={"Hiệu suất "+role}>
            <div className="role-performance-heading">
              <h2 aria-label={"Hiệu suất · {role}".replace("{role}", role)}>Hiệu suất · {role} <InfoTip label="Hiệu suất · vai trò">Điểm tổng hợp theo vai trò trên thang 100, kèm độ phủ, cỡ mẫu và độ tin cậy. Mở Chi tiết dữ liệu để xem bộ lọc và phiên bản tính.</InfoTip></h2>
              <span className={source === "DEMO" ? "demo" : "muted"}>{source} · {p.queueId === 440 ? "Flex" : "Solo/Duo"}</span>
            </div>
            <div className="score-grid">
              {p.performance !== null && <div className="primary-role-score">
                <small>Điểm hiệu suất</small>
                <strong>{number(p.performance)}<span>/100</span></strong>
              </div>}
              {p.consistency !== null && <div>
                <small>Độ ổn định</small><strong>{number(p.consistency)}</strong>
              </div>}
              <div><small>Độ phủ dữ liệu</small><strong>{pct(p.coverage)}</strong></div>
            </div>
            <div className="role-performance-evidence">
              <span>{p.sample} trận đúng vai trò</span>
              <span className="confidence-label" data-confidence={p.confidence}>
                Tin cậy · {confidence[p.confidence]}
              </span>
            </div>
            <details className="role-performance-details">
              <summary>Chi tiết dữ liệu</summary>
              <dl>
                <div><dt>Trận có điểm</dt><dd>{p.valid}/{p.sample}</dd></div>
                <div><dt>Cỡ mẫu hiệu dụng</dt><dd>{number(p.effectiveSample)}</dd></div>
                <div><dt>Giới hạn mẫu</dt><dd>{p.limit} trận</dd></div>
                <div><dt>Patch</dt><dd>{p.patch ?? (p.patches.join(", ") || "Tất cả")}</dd></div>
                <div><dt>Bán rã trọng số</dt><dd>{p.halfLifeDays} ngày</dd></div>
                {p.windowStart && p.windowEnd && <div><dt>Khoảng thời gian</dt>
                  <dd>{date(p.windowStart)} – {date(p.windowEnd)}</dd></div>}
                <div><dt>Cập nhật</dt><dd><time dateTime={p.asOf}>{formatDateTime(p.asOf)}</time></dd></div>
                <div><dt>Phiên bản</dt><dd>{p.version}</dd></div>
              </dl>
            </details>
          </section>
          <div className="role-phases">
            {phases.some((k) => p.phases[k].score !== null) && <section className="panel">
              <h2 aria-label="Điểm theo giai đoạn">Điểm theo giai đoạn <InfoTip label="Điểm theo giai đoạn">Điểm đầu, giữa và cuối trận dựa trên diễn biến vàng và tham gia hạ gục trong timeline. Chỉ hiển thị giai đoạn đủ bằng chứng.</InfoTip></h2>
              {phases.map((k, i) => p.phases[k].score !== null && (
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
                {components.filter((k) => p.components[k].score !== null).map((k) => (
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
            </section>}
          </div>
        </>
      )}

        </div>
      </div>
      {overview.games > 0 && <section className="style-card table-panel"><h2 aria-label="Chỉ số theo tướng">Chỉ số theo tướng <InfoTip label="Chỉ số theo tướng">Thống kê theo từng tướng trong mẫu hiện tại. Bấm tiêu đề cột để sắp xếp; thanh xanh là thắng, đỏ là thua. Chỉ số phụ có cỡ mẫu riêng.</InfoTip></h2>
        <ChampionTable champions={overview.champions} total={{...overview,id:0,name:"Tất cả tướng"}} />
      </section>}
      {p && p.sample > 0 && <>
          <section className="panel">
            <h2 aria-label={"Bể tướng · {role}".replace("{role}", role)}>Bể tướng · {role} <InfoTip label="Bể tướng · vai trò">Mức sử dụng và hiệu suất tướng trong vai trò đang xem. HLV có thể ghi đè phân loại Signature, Comfort hoặc Experimental kèm lý do.</InfoTip></h2>
            {!p.pool.length && <p>Chưa có tướng trong mẫu.</p>}
            {p.pool.map((c) => (
              <article className="item" key={c.id}>
                <div className="row">
                  <strong className="champ-name"><ChampionPortrait id={c.id} />{c.name}</strong>
                  <span>{c.decision?.category ?? c.category ?? "Chưa phân loại"}</span>
                </div>
                <p>
                  {c.games} trận · Tỷ lệ chọn {pct(c.pickRate)}
                  {c.performance !== null && <> · Hiệu suất {number(c.performance)} ({c.scoredGames} trận có điểm)</>}
                </p>
                <p className="muted">
                  {c.wins}/{c.knownResults} kết quả xác định là thắng · Tỷ lệ thắng {pct(c.winRate)} · Sau hiệu
                  chỉnh {pct(c.adjustedWinRate)} · Lần cuối {date(c.lastPlayed)}
                </p>
                {c.oneTrick && (
                  <p className="flex-role">
                    Có dấu hiệu chuyên một tướng · hơn {number(c.relativeGap)} điểm so với {c.peerGames} trận có điểm trên các tướng khác.
                  </p>
                )}

                {c.decision && (
                  <p>
                    HLV · {c.decision.reason} · {date(c.decision.changedAt)} · Phân loại tự động{" "}
                    {c.category ?? "chưa đủ dữ liệu"}
                  </p>
                )}
                {canEdit && <CoachCategory
                  id={id}
                  role={role}
                  source={source} queueId={queueId}
                  championId={c.id}
                  current={c.decision?.category ?? null}
                />}
              </article>
            ))}
          </section>
          <section className="panel">
            <h2 aria-label="Lịch sử và bằng chứng">Lịch sử và bằng chứng <InfoTip label="Lịch sử và bằng chứng">Các trận dùng để tính hồ sơ vai trò. Mở từng trận để xem chỉ số thô, điểm, độ phủ và bằng chứng mục tiêu.</InfoTip></h2>
            {!p.history.length && <p>Trang này chưa có trận.</p>}
            {p.history.map((g) => (
              <details className="item" key={g.id}>
                <summary>
                  <ChampionPortrait id={g.championId} size={24} /> {g.win === null ? "Chưa rõ" : g.win ? "Thắng" : "Thua"} · {g.championName} · {date(g.playedAt)} · {g.id}
                </summary>
                <p>
                  {g.win === null ? "Chưa rõ kết quả" : g.win ? "Thắng" : "Thua"} · {g.duration} giây · Patch{" "}
                  {g.patch} · {g.timeline ? "Có timeline" : "Thiếu timeline"}
                </p>
                <p>
                  {g.kills != null && g.deaths != null && g.assists != null && <>K/D/A {g.kills}/{g.deaths}/{g.assists} · </>}{g.score !== null && <>Hiệu suất {number(g.score)} · </>}Độ phủ {pct(g.coverage)} · Trọng số gần đây {number(g.weight, 3)}
                </p>
                <p>{phases.filter((k) => g.phases[k] !== null).map((k) => labels[k] + " " + number(g.phases[k])).join(" · ")}</p>
                {g.objectiveEvidence && <p className="muted">
                  Mục tiêu · {g.objectiveEvidence.credited}/{g.objectiveEvidence.observed} sự kiện xác định có tham gia · {g.objectiveEvidence.unknown} sự kiện thiếu thông tin hỗ trợ
                </p>}
                {g.metrics.filter((m) => m.raw !== null && m.score !== null).map((m) => (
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
                {page > 1 && <Link scroll={false} href={url(role, page - 1)}>Trang trước</Link>}
                <span>
                  Trang {page} / {p.pages}
                </span>
                {page < p.pages && <Link scroll={false} href={url(role, page + 1)}>Trang sau</Link>}
              </nav>
            )}
          </section>
        </>}
    </div>
  );
}
