import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import type { Report } from "@/engines/scouting/report";
import { phases } from "@/config/player-analytics";
const fmt = (n: number | null, digits = 1) =>
  n === null ? "Chưa đủ dữ liệu" : n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const percent = (n: number | null) => (n === null ? "Chưa đủ dữ liệu" : fmt(n * 100) + "%");
const labels = { early: "Đầu trận", mid: "Giữa trận", late: "Cuối trận" };
const confidence = { INSUFFICIENT: "Chưa đủ mẫu", LOW: "Thấp", MEDIUM: "Trung bình", HIGH: "Cao" };
export function ReportView({ report: r }: { report: Report }) {
  const names = new Map(r.players.map((p) => [p.id, p.name]));
  return (
    <>
      <header className="panel">
        <h2>{r.name}</h2>
        <p>
          {r.filters.source} · Patch {r.filters.patch ?? "tất cả"} · Tối đa {r.filters.limit} trận mỗi mẫu
        </p>
        <p>
          {formatDateTime(r.asOf)} · {r.version} · Hồ sơ {r.profileVersion}
        </p>
      </header>
      <section className="panel">
        <h2>Bằng chứng thi đấu cùng đội</h2>
        <p>Flex 440 · Năm tài khoản thuộc roster hiện tại xuất hiện cùng bên trong một trận đã kết thúc.</p>
        {r.team.games.length === 0 ? (
          <p>Chưa có trận Flex đủ năm người cùng bên.</p>
        ) : (
          <>
            <p>
              {r.team.games.length} trận xác minh · Thắng {r.team.results.count}/{r.team.results.total} trận
              biết kết quả · {percent(r.team.results.rate)} · Tin cậy {confidence[r.team.confidence]}
            </p>
            <p>{r.team.resourceSamples} trận xác định được người dẫn vàng và người dẫn sát thương.</p>
            {r.team.resourceLeaders.map((l) => (
              <p key={l.playerId}>
                {names.get(l.playerId)} dẫn cả hai chỉ số trong {l.games}/{r.team.resourceSamples} trận.
              </p>
            ))}
            <details>
              <summary>Xem trận Flex và năm cầu thủ</summary>
              {r.team.games.map((g) => (
                <p key={g.id}>
                  {g.id} · {g.at} · {g.patch} · {g.side} · {g.members.map((id) => names.get(id)).join(", ")} ·{" "}
                  {g.win === null ? "Thiếu kết quả" : g.win ? "Thắng" : "Thua"}
                </p>
              ))}
            </details>
          </>
        )}
      </section>
      <section className="stack">
        <h2>Xu hướng cá nhân · Solo/Duo 420</h2>
        {!r.players.length && <p className="panel">Roster đối thủ còn trống.</p>}
        {r.players.map((p) => (
          <article key={p.id} className="panel stack">
            <div>
              <h3>
                <Link href={"/coach/players/" + p.id}>{p.name}</Link>
              </h3>
              <p>
                {r.version === "scouting-1.0.0" && r.filters.source === "RIOT"
                  ? `${p.riotId} (Riot ID khai báo khi lập bản cũ, chưa xác minh)`
                  : p.riotId ?? "Riot ID chưa xác minh"} · Vai trò HLV khai báo · {p.declaredRole ?? "Chưa rõ vai trò"}
              </p>
            </div>
            {!p.roles.length && (
              <p>Chưa có lịch sử hợp lệ với vai trò quan sát được. Có thể đồng bộ từ hồ sơ cầu thủ.</p>
            )}
            {p.roles.map((v) => (
              <section key={v.role} className="item stack">
                <h4>
                  {v.role} · {v.sample} trận
                </h4>
                <p>
                  Độ phủ hồ sơ {percent(v.coverage)} · Tin cậy {confidence[v.confidence]}
                </p>
                <div>
                  <strong>Tướng đáng chú ý</strong>
                  {v.threats.map((c) => (
                    <details key={c.id}>
                      <summary>
                        {c.name} · {fmt(c.threat)} điểm{c.oneTrick ? " · Ứng viên chuyên tướng" : ""}
                      </summary>
                      <p>
                        Chọn {c.games}/{v.sample} ({percent(c.pickRate)}) · Thắng {c.wins}/{c.knownResults}{" "}
                        kết quả đã biết · WR hiệu chỉnh {percent(c.adjustedWinRate)}
                        {" · "}Hiệu suất {fmt(c.performance)} từ {c.scoredGames} trận · Tin cậy{" "}
                        {confidence[c.confidence]}
                      </p>
                      <p>
                        Trọng số chọn / WR hiệu chỉnh / hiệu suất · {percent(r.rules.threat.pick)} /{" "}
                        {percent(r.rules.threat.win)} / {percent(r.rules.threat.performance)}. Chênh hiệu suất
                        với {c.peerGames} trận tướng khác · {fmt(c.relativeGap)}. Ngưỡng chuyên tướng ·{" "}
                        {r.rules.oneTrick.games} trận có điểm, tỷ lệ chọn từ{" "}
                        {percent(r.rules.oneTrick.pickRate)}, ít nhất {r.rules.oneTrick.peerGames} trận đối
                        chiếu và hơn ít nhất {r.rules.oneTrick.gap} điểm.
                      </p>
                    </details>
                  ))}
                </div>
                <p>
                  Tử vong trước phút {r.rules.cutoffMinutes} · {v.deaths.count}/{v.deaths.total} trận có
                  timeline dùng được · {percent(v.deaths.rate)}
                </p>
                <p>
                  Thua vàng phút 15 · {v.deficit.count}/{v.deficit.total} trận có đối chiếu đúng vai trò ·{" "}
                  {percent(v.deficit.rate)} · Trung vị {fmt(v.medianGd15)} vàng.{" "}
                  {v.laneWeakness === true
                    ? "Thường thua vàng ở vai trò này."
                    : v.laneWeakness === null
                      ? "Chưa đủ bằng chứng về điểm yếu."
                      : ""}
                </p>
                <p>
                  {phases
                    .map(
                      (k) => labels[k] + " " + fmt(v.phases[k].score) + " (" + v.phases[k].games + " trận)",
                    )
                    .join(" · ")}
                  {v.strongPhases.length > 0 &&
                    " · Pha nổi bật theo mẫu: " + v.strongPhases.map((k) => labels[k]).join(", ")}
                </p>
                <p>
                  Tỷ trọng cá nhân · Vàng {percent(v.goldShare)} · Sát thương {percent(v.damageShare)} ·{" "}
                  {v.resourceGames} trận đủ cả hai chỉ số.{" "}
                  {v.hypothesis === "CARRY"
                    ? "Giả thuyết SoloQ: chủ lực tài nguyên."
                    : v.hypothesis === "WEAK_SIDE"
                      ? "Giả thuyết SoloQ: thường chơi ít tài nguyên."
                      : "Chưa đủ tín hiệu cho giả thuyết chủ lực hoặc cánh yếu."}
                </p>
                <details>
                  <summary>Bằng chứng từng trận · {v.evidence.length}</summary>
                  {v.evidence.map((g) => (
                    <p key={g.id}>
                      {g.id} · {g.at} · Patch {g.patch} · {v.threats.find((c) => c.id === g.champion)?.name} ·
                      GD15 {fmt(g.gd15)}
                      {" · "}Tử vong sớm {g.earlyDeath === null ? "chưa rõ" : g.earlyDeath ? "có" : "không"} ·
                      Vàng {percent(g.goldShare)} · Sát thương {percent(g.damageShare)}
                      {" · "}
                      {phases.map((k) => labels[k] + " " + fmt(g.phases[k])).join(" / ")}
                    </p>
                  ))}
                </details>
              </section>
            ))}
          </article>
        ))}
      </section>
    </>
  );
}
