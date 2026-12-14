import { BackButton } from "../../../back-button";
import {matchWindow} from "@/config/match-window";
import { resourceOwner } from "@/modules/auth/authorization";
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
  await ownedPage(id, readTeam, "team");

  const selection = z.object({ report: z.uuid().optional(), prep: z.uuid().optional() }).safeParse(query);
  if (!selection.success) notFound();
  const actor=await pageCoach();
  const db = getDb(),
    ownerId = selection.data.prep ? await resourceOwner(await pageCoach(), "preparation", selection.data.prep, "read") : (await pageCoach()).id,
    where = { ownerId, opponentId: id };
  const [history, preps] = await Promise.all([
    db.scoutingReport.findMany({
      where:{...where,...(actor.role==="ADMIN"?{}:{OR:[{preparedForTeam:{coachId:actor.id}},{preparedForTeamId:null,ownerId:actor.id},{preparations:{some:{home:{coachId:actor.id}}}}]})},
      orderBy: [{ computedAt: "desc" }, { id: "asc" }],
      take: 20,
      select: { id: true, computedAt: true },
    }),
    db.matchupPreparation.findMany({
      where:{...where,...(actor.role==="ADMIN"?{}:{home:{coachId:actor.id}})},
      orderBy: { createdAt: "desc" },
      select: { id: true, teamId: true, createdAt: true, scoutingId: true, home: { select: { name: true } } },
    }),
  ]);
  const prep = preps.find((p) => p.id === selection.data.prep);
  if (selection.data.prep && !prep) notFound();
  const reportId = selection.data.report ?? prep?.scoutingId ?? history[0]?.id ?? null;
  const report = reportId
    ? await ownedPage(reportId, (owner, r) => new ScoutingService(db).read(owner, id, r), "report")
    : null;
  return (
    <div className="scouting stack">
      <header><BackButton href={prep ? "/coach/preparations/" + prep.id : "/coach/teams/" + id} />
        <h1>Báo cáo đối thủ</h1>
      </header>
      <ScoutingActions
        key={reportId}
        opponentId={id}
        reportId={reportId}
        prep={prep?.id ?? null}
        source={report?.filters.source ?? "RIOT"}
        limit={Math.min(report?.filters.limit ?? matchWindow,matchWindow)}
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
