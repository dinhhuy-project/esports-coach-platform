import { BackButton } from "../../../back-button";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { WorkflowNav } from "../workflow-nav";
import { notFound } from "next/navigation";
import { Layers } from "./layers";
import { getDb } from "@/lib/db";
import { ownedPage } from "../../../access";
import { TacticalService } from "@/modules/tactics/service";
import { revisionQuery } from "@/modules/tactics/contracts";
import { TacticalActions } from "./actions";
import "./tactics.css";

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
  const registered = await ownedPage(id,(owner,prep)=>getDb().matchupPreparation.findFirst({where:{id:prep,ownerId:owner},select:{tournamentId:true}}));
  const p = data.plan,
    url = "/coach/preparations/" + id + "/tactics";
  return (
    <div className="tactics stack">
      <header><BackButton href={"/coach/preparations/" + id} />
        <WorkflowNav id={id} />
        <h1>Kế hoạch chiến thuật</h1>
        {!registered?.tournamentId && <p>Hồ sơ lịch sử chỉ để xem; các phiên bản và bản in đã lưu vẫn được giữ nguyên.</p>}
        {data.selectedId && <Link href={"/coach/preparations/" + id + "/drafts"}>Mở Draft Studio</Link>}
      </header>
      {p && (
        <>
          <section className="panel">
            <h2>
              Phiên bản {p.revision} · {p.finalized ? "Đã chốt" : "Bản nháp"}
            </h2>
            <p>
              Lưu lúc {formatDateTime(p.createdAt)} · Sinh lúc {formatDateTime(p.generated.generatedAt)}
            </p>
            <nav className="row">
              {p.finalized && p.generated.finalSheet && (
                <Link href={"/coach/preparations/" + id + "/final/" + p.revision}>Mở bản chuẩn bị để in</Link>
              )}
              {data.latestFinalRevision && data.latestFinalRevision !== p.revision && (
                <Link href={"/coach/preparations/" + id + "/final/" + data.latestFinalRevision}>
                  Bản chuẩn bị đã lưu gần nhất
                </Link>
              )}
              {p.revision > 1 && <Link scroll={false} href={url + "?revision=" + (p.revision - 1)}>Phiên bản trước</Link>}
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
        !requested && Boolean(registered?.tournamentId) && (
          <TacticalActions
            key={p?.revision ?? 0}
            id={id}
            revision={p?.revision ?? 0}
            hasDraft={p?.generated.home.composition.stage === "CONFIRMED"}
            finalized={Boolean(p?.finalized || data.invalidated)}
            edits={p?.edits ?? { roles: {} }}
          />
        )
      )}
    </div>
  );
}
