import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { QueryForm } from "../../../query-form";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LineupService } from "@/modules/lineups/service";
import { filtersInput } from "@/modules/lineups/contracts";
import { getDb } from "@/lib/db";
import { listTeams, readTeam } from "@/modules/teams/ownership";
import { ownedPage, pageCoach } from "../../../access";
import { Matrix } from "./matrix";
import { Workbench } from "./workbench";
import "./lineups.css";

export default async function Lineups({ params, searchParams }: PageProps<"/coach/teams/[id]/lineups">) {
  const { id } = await params,
    query = await searchParams;
  const team = await ownedPage(id, readTeam);
  if (team.kind !== "HOME") notFound();
  const owner = (await pageCoach()).id,
    svc = new LineupService(getDb());
  const prepId = query.prep;
  if (prepId !== undefined && !z.uuid().safeParse(prepId).success) notFound();
  const prep = typeof prepId === "string" ? await ownedPage(prepId, (o, p) => svc.read(o, p)) : null;
  if (prep && prep.teamId !== id) notFound();
  const filter = filtersInput.safeParse({
    source: query.source ?? prep?.context?.source,
    patch: query.patch === "" ? null : (query.patch ?? prep?.context?.patch),
  });
  if (!filter.success) notFound();
  const live = prep?.confirmation && prep.context ? prep.context : await svc.matrix(owner, id, filter.data);
  const [history, teams] = await Promise.all([svc.list(owner, id), listTeams(owner)]);
  const ctx = prep?.context ?? live,
    url = "/coach/teams/" + id + "/lineups";
  return (
    <div className="lineups stack">
      <header>
        <Link href={"/coach/teams/" + id}>← {team.name}</Link>
        <h1>Phối hợp và đội hình</h1>
      </header>
      {prep && <p><Link href={"/coach/preparations/" + prep.id}>Tiến độ chuẩn bị trận →</Link></p>}
      {prep && <Link href={"/coach/preparations/" + prep.id + "/tactics"}>Kế hoạch chiến thuật</Link>}
      {prep?.opponentId && <Link href={"/coach/teams/" + prep.opponentId + "/scouting?prep=" + prep.id + (prep.scoutingId ? "&report=" + prep.scoutingId : "")}>
        {prep.scoutingId ? "Mở báo cáo đối thủ đã chốt" : "Chọn báo cáo đối thủ cho hồ sơ"}
      </Link>}
      {!prep?.confirmation && (
        <QueryForm className="panel slots">
          {prep && <input type="hidden" name="prep" value={prep.id} />}
          <label>
            Nguồn dữ liệu
            <select name="source" defaultValue={live.source}>
              <option value="RIOT">Riot</option>
              <option value="DEMO">DEMO</option>
            </select>
          </label>
          <label>
            Patch
            <input
              name="patch"
              defaultValue={live.patch ?? ""}
              placeholder="Tất cả"
              pattern="[0-9]{1,3}[.][0-9]{1,3}"
            />
          </label>
          <button>Áp dụng bộ lọc</button>
        </QueryForm>
      )}
      {prep?.context && <p>Ma trận của bản sinh đã lưu · {formatDateTime(ctx.asOf)}</p>}
      <Matrix key={ctx.asOf} ctx={ctx} />
      <Workbench
        key={[prep?.id, prep?.revision, live.source, live.patch].join("/")}
        teamId={id}
        live={live}
        prep={prep}
        opponents={teams.filter((t) => t.kind === "OPPONENT")}
      />
      <section className="panel">
        <div className="row">
          <h2>Hồ sơ đã lưu</h2>
          {prep && <Link href={url}>Hồ sơ mới</Link>}
        </div>
        {!history.length && <p>Chưa có hồ sơ chuẩn bị.</p>}
        {history.map((h) => (
          <p className="item" key={h.id}>
            <Link scroll={false} href={url + "?prep=" + h.id}>
              {h.selectedId ? "Đã xác nhận" : "Đang chuẩn bị"} · {h.opponent?.name ?? team.name} ·{" "}
              {formatDateTime(h.createdAt)}
            </Link>
          </p>
        ))}
      </section>
    </div>
  );
}
