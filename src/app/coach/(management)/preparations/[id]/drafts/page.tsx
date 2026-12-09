import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { DraftService } from "@/modules/drafts/service";
import { ownedPage } from "../../../access";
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
      {data.starters.length > 0 ? (
        <NewDraft preparationId={id} />
      ) : (
        <p>Chốt đội hình năm người để tạo bản draft.</p>
      )}
      {data.drafts.length > 0 && (
        <ul className="draft-list">
          {data.drafts.map((d) => (
            <li key={d.id}>
              <Link
                href={base + "/drafts?draft=" + d.id}
                aria-current={d.id === data.draft?.id ? "page" : undefined}
              >
                {d.ownSide === "BLUE" ? "Nhà bên xanh" : "Nhà bên đỏ"} ·{" "}
                {new Date(d.createdAt).toLocaleString("vi-VN", { timeZone: "UTC" })} UTC · {d.id.slice(0, 8)}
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
        <Link href={base + "/tactics"}>← Kế hoạch chiến thuật</Link>
        <h1>Draft Studio</h1>
        <p>Standard · {data.source ?? "Chưa chốt đội hình"}</p>
      </header>
      {data.draft ? (
        <>
          <details className="panel">
            <summary>Kịch bản trong hồ sơ ({data.drafts.length})</summary>
            {scenarios}
          </details>
          <DraftBoard
            key={data.draft.id}
            initial={data.draft}
            starters={data.starters}
            demo={data.source === "DEMO"}
          />
        </>
      ) : (
        <section className="panel stack">
          <h2>Kịch bản Standard</h2>
          {scenarios}
        </section>
      )}
    </div>
  );
}
