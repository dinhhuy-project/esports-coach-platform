import { BackButton } from "../../../back-button";
import { CreationDialog } from "../../../creation-dialog";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { WorkflowNav } from "../workflow-nav";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { DraftService } from "@/modules/drafts/service";
import { ownedPage } from "../../../access";
import { NewSeries } from "../series/forms";
import { DraftBoard, NewDraft } from "./studio";
import "./studio.css";

export default async function DraftPage({
  params,
  searchParams,
}: PageProps<"/coach/preparations/[id]/drafts">) {
  const { id } = await params,
    query = z
      .uuid()
      .optional()
      .safeParse((await searchParams).draft);
  if (!query.success) notFound();
  const data = await ownedPage(id, (owner, prep) =>
    new DraftService(getDb()).workspace(owner, prep, query.data),
  );
  const base = "/coach/preparations/" + id;
  const scenarios = (
    <>
      {data.tournament && data.starters.length > 0 ? (
        data.tournament?.rules.draftMode === "FEARLESS" ? <p>Giải dùng Fearless. Tạo hoặc mở series theo BO đã cấu hình.</p> : <CreationDialog title="Tạo draft Standard"><NewDraft preparationId={id} bestOf={data.tournament?.rules.bestOf}/></CreationDialog>
      ) : (
        <p>Chốt đội hình năm người để tạo bản draft.</p>
      )}
      {data.tournament && data.starters.length > 0 && data.tournament.rules.draftMode !== "STANDARD" && <CreationDialog title="Tạo series Fearless"><NewSeries prep={id} bestOf={data.tournament?.rules.bestOf}/></CreationDialog>}
      {data.series.length > 0 && (
        <ul className="draft-list">
          {data.series.map((s) => (
            <li key={s.id}>
              <Link href={base + "/series/" + s.id}>
                Series Fearless · BO{s.bestOf} · {s.id.slice(0, 8)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.drafts.length > 0 && (
        <ul className="draft-list">
          {data.drafts.map((d) => (
            <li key={d.id}>
              <Link
                scroll={false} href={base + "/drafts?draft=" + d.id}
                aria-current={d.id === data.draft?.id ? "page" : undefined}
              >
                {d.seriesId && "Fearless · Ván " + d.gameNumber + " · "}
                {d.ownSide === "BLUE" ? "Nhà bên xanh" : "Nhà bên đỏ"} ·{" "}
                {formatDateTime(d.createdAt)} · {d.id.slice(0, 8)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
  return (
    <div className="studio stack">
      <header>
        <WorkflowNav id={id}><BackButton href={"/coach/preparations/" + id} /></WorkflowNav>
        <h1>Draft Studio</h1>
        {!data.tournament && <p>Hồ sơ lịch sử chỉ để xem. Tạo hồ sơ theo giải để cấm/chọn mới.</p>}
        <p>
          {data.draft?.series ? "Hard Fearless" : data.draft ? "Standard" : "Standard / Hard Fearless"} ·{" "}
          {data.source ?? "Chưa chốt đội hình"}
        </p>
      </header>
      {data.draft && data.advice ? (
        <>
          <details className="panel">
            <summary>Kịch bản trong hồ sơ ({data.drafts.length})</summary>
            {scenarios}
          </details>
          <fieldset disabled={!data.tournament}><DraftBoard
            key={data.draft.id}
            initial={data.draft}
            context={data.advice}
            starters={data.starters}
            demo={data.source === "DEMO"}
          /></fieldset>
        </>
      ) : (
        <section className="panel stack">
          <h2>Kịch bản và series</h2>
          {scenarios}
        </section>
      )}
    </div>
  );
}
