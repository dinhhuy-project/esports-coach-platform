import { BackButton } from "../../../../back-button";
import { formatDateTime } from "@/lib/datetime";
import { notFound } from "next/navigation";
import { ownedPage } from "../../../../access";
import { getDb } from "@/lib/db";
import { revisionQuery } from "@/modules/tactics/contracts";
import { TacticalService } from "@/modules/tactics/service";
import { roles } from "@/config/player-analytics";
import { Layers } from "../../tactics/layers";
import { PrintButton } from "../print";
import "../../tactics/tactics.css";
import "../final.css";
import { tournamentContext } from "@/modules/tournaments/contracts";

export default async function FinalPreparation({
  params,
}: PageProps<"/coach/preparations/[id]/final/[revision]">) {
  const { id, revision } = await params,
    rev = revisionQuery.safeParse(revision);
  if (!rev.success) notFound();
  const { plan, invalidated } = await ownedPage(id, (owner, prep) =>
    new TacticalService(getDb()).read(owner, prep, rev.data),
  );
  const sheet = plan?.generated.finalSheet;
  if (!plan?.finalized || !sheet) notFound();
  const context = await ownedPage(id, (owner, prep) => getDb().matchupPreparation.findFirst({where:{id:prep,ownerId:owner},select:{tournamentContext:true}}));
  const tournament = context?.tournamentContext ? tournamentContext.parse(context.tournamentContext) : null;
  const name = (n: number | undefined) =>
    sheet.turns.find((t) => t.championId === n)?.name ?? "Chưa phân vai";
  const enemy = sheet.ownSide === "BLUE" ? "RED" : "BLUE",
    home = plan.generated.home;
  return (
    <article className="final-prep tactics stack">
      <header><BackButton href={"/coach/preparations/" + id + "/tactics?revision=" + rev.data} />
        {tournament && <p>Giải: {tournament.name} · BO{tournament.rules.bestOf} · {tournament.rules.draftMode} · Luật phiên bản {tournament.ruleVersion+1}</p>}
        <div className="row screen-only">
          <PrintButton />
        </div>
        <h1>Bản chuẩn bị trước trận</h1>
        <h2>
          {sheet.team}
          {sheet.opponent && " gặp " + sheet.opponent}
        </h2>
        <p>
          {home.source} · Phiên bản {plan.revision} · Lưu lúc {formatDateTime(plan.createdAt)}
        </p>
        {invalidated && (
          <strong role="status">
            Bản lịch sử · Draft đã mất hiệu lực do hiệu chỉnh ván {invalidated.changedGame}.
          </strong>
        )}
      </header>
      <section className="panel">
        <h2>Đội hình xuất phát</h2>
        <p>
          Nhà bên {sheet.ownSide === "BLUE" ? "xanh" : "đỏ"} ·{" "}
          {sheet.series
            ? "Fearless BO" +
              sheet.series.bestOf +
              " · Ván " +
              sheet.series.game +
              " · Lịch sử " +
              sheet.series.historyRevision
            : "Standard"}
        </p>
        <table>
          <thead>
            <tr>
              <th>Vai trò</th>
              <th>Đội nhà</th>
              <th>Tướng nhà</th>
              <th>Tướng đối thủ</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r}>
                <th>{r}</th>
                <td>{home.starters[r].name}</td>
                <td>{name(sheet.assignments[sheet.ownSide][r])}</td>
                <td>{name(sheet.assignments[enemy][r])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Dự bị · {sheet.bench.name}</p>
      </section>
      <section className="panel">
        <h2>Kịch bản cấm/chọn</h2>
        <p>
          {sheet.ruleset} · Draft {sheet.draftId} · Phiên bản {sheet.draftRevision}
        </p>
        {sheet.series && (
          <p>
            Khóa Fearless ·{" "}
            {sheet.series.locks.map((l) => l.name + " (ván " + l.game + ")").join(", ") || "0 tướng"}
          </p>
        )}
        <ol className="final-turns">
          {sheet.turns.map((t, i) => (
            <li key={i}>
              {i + 1}. {t.side === "BLUE" ? "Xanh" : "Đỏ"} · {t.kind === "BAN" ? "Cấm" : "Chọn"} · {t.name}
            </li>
          ))}
        </ol>
      </section>
      <Layers view={plan} expanded />
      <footer className="panel">
        <h2>Nguồn và phiên bản</h2>
        <p>
          {sheet.version} · {sheet.adviceVersion} · {plan.generated.analysis?.tags} · {plan.generated.version}{" "}
          · {home.lineupVersion}
        </p>
        <p>
          Catalog · {[...new Set(sheet.turns.map((t) => t.catalogVersion))].join(", ")} · Đội hình chốt lúc{" "}
          {formatDateTime(home.confirmedAt)} · Chiến thuật sinh lúc {formatDateTime(plan.generated.generatedAt)}
        </p>
        <p>
          Scouting ·{" "}
          {plan.generated.opponent
            ? plan.generated.opponent.version + " · " + formatDateTime(plan.generated.opponent.asOf)
            : "Chưa có báo cáo đã chốt"}
        </p>
      </footer>
    </article>
  );
}
