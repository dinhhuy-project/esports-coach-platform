import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { readTeam } from "@/modules/teams/ownership";
import { ScoutingService } from "@/modules/scouting/service";
import { ownedPage, pageCoach } from "../../../access";
import { ScoutingActions } from "./actions";
import { ReportView } from "./report";
import "./scouting.css";
export default async function ScoutingPage({
  params,
  searchParams,
}: PageProps<"/coach/teams/[id]/scouting">) {
  const { id } = await params,
    query = await searchParams;
  const opponent = await ownedPage(id, readTeam);
  if (opponent.kind !== "OPPONENT") notFound();
  const selection = z.object({ report: z.uuid().optional(), prep: z.uuid().optional() }).safeParse(query);
  if (!selection.success) notFound();
  const db = getDb(),
    ownerId = (await pageCoach()).id,
    where = { ownerId, opponentId: id };
  const [history, preps] = await Promise.all([
    db.scoutingReport.findMany({
      where,
      orderBy: [{ computedAt: "desc" }, { id: "asc" }],
      take: 20,
      select: { id: true, computedAt: true },
    }),
    db.matchupPreparation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: { id: true, teamId: true, createdAt: true, scoutingId: true, home: { select: { name: true } } },
    }),
  ]);
  const prep = preps.find((p) => p.id === selection.data.prep);
  if (selection.data.prep && !prep) notFound();
  const reportId = selection.data.report ?? prep?.scoutingId ?? history[0]?.id ?? null;
  const report = reportId
    ? await ownedPage(reportId, (owner, r) => new ScoutingService(db).read(owner, id, r))
    : null;
  return (
    <div className="scouting stack">
      <header>
        <Link href={"/coach/teams/" + id}>← {opponent.name}</Link>
        <h1>Báo cáo đối thủ</h1>
        {prep && <p><Link href={"/coach/preparations/"+prep.id}>Tiến độ chuẩn bị trận →</Link></p>}
      </header>
      <ScoutingActions
        key={reportId}
        opponentId={id}
        reportId={reportId}
        prep={prep?.id ?? null}
        source={report?.filters.source ?? "RIOT"}
        limit={report?.filters.limit ?? 50}
        patch={report?.filters.patch ?? null}
        preparations={preps.map((p) => ({
          id: p.id,
          name: p.home.name + " · " + formatDateTime(p.createdAt),
          linked: p.scoutingId,
        }))}
      />
      {report ? (
        <ReportView report={report} />
      ) : (
        <p className="panel">Chưa có báo cáo. Chọn nguồn và tạo báo cáo từ lịch sử đã đồng bộ.</p>
      )}
      {prep && (
        <Link href={"/coach/teams/" + prep.teamId + "/lineups?prep=" + prep.id}>Quay lại hồ sơ chuẩn bị</Link>
      )}
      {history.length > 0 && (
        <details className="panel">
          <summary>20 báo cáo gần nhất</summary>
          {history.map((h) => (
            <p key={h.id}>
              <Link scroll={false} href={"?report=" + h.id + (prep ? "&prep=" + prep.id : "")}>
                {formatDateTime(h.computedAt)}
              </Link>
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
