import { BackButton } from "../../../../back-button";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { ownedPage } from "../../../../access";
import { loadSeries } from "@/modules/series/service";
import { fearlessContext } from "@/engines/draft/fearless";
import { GameForms } from "../forms";
import "../../drafts/studio.css";
export default async function SeriesPage({
  params,
  searchParams,
}: PageProps<"/coach/preparations/[id]/series/[seriesId]">) {
  const { id, seriesId } = await params,
    q = await searchParams;
  const query = z
    .object({
      game: z
        .string()
        .regex(/^[1-5]$/)
        .optional(),
      revision: z
        .string()
        .regex(/^\d{1,9}$/)
        .optional(),
    })
    .safeParse(q);
  if (!z.uuid().safeParse(seriesId).success || !query.success) notFound();
  const game = Number(query.data.game ?? 1),
    rev = query.data.revision === undefined ? undefined : Number(query.data.revision);
  const { s, drafts } = await ownedPage(id, (ownerId, prep) =>
    getDb().$transaction(
      async (tx) => {
        const s = await loadSeries(tx, ownerId, seriesId, prep, rev);
        const drafts = await tx.draftPlan.findMany({
          where: { ownerId, preparationId: prep, seriesId, gameNumber: game },
          select: { id: true, ownSide: true, historyRevision: true },
          orderBy: { createdAt: "desc" },
        });
        return { s, drafts };
      },
      { isolationLevel: "RepeatableRead" },
    ),
  );
  if (game > s.bestOf) notFound();
  const ctx = fearlessContext(s.bestOf, game, s.games);
  const base = "/coach/preparations/" + id,
    url = base + "/series/" + s.id;
  const name = (id: number) => s.catalog.find((c) => c.id === id)?.name ?? String(id);
  const actual = s.games[game - 1],
    archive = s.currentRevision !== s.revision;
  return (
    <div className="studio stack">
      <header><BackButton href={base + "/drafts"} />
        <h1>Series Fearless · BO{s.bestOf}</h1>
        <p>
          Lịch sử thực chiến · Phiên bản {s.revision} · {s.source} · {formatDateTime(s.recordedAt)}
        </p>
      </header>
      <nav className="row" aria-label="Ván trong series">
        {Array.from({ length: s.bestOf }, (_, i) => (
          <Link
            scroll={false}
            aria-current={i + 1 === game ? "page" : undefined}
            key={i}
            href={url + "?game=" + (i + 1) + (archive ? "&revision=" + s.revision : "")}
          >
            Ván {i + 1}
          </Link>
        ))}
      </nav>
      <section className="panel stack">
        <h2>
          Ván {game} · {actual ? "Đã ghi nhận thực tế" : "Chưa ghi nhận thực tế"}
        </h2>
        {actual && (
          <>
            <p>Đội nhà bên {actual.ownSide === "BLUE" ? "xanh" : "đỏ"}</p>
            <p>Xanh · {actual.blue.map(name).join(", ")}</p>
            <p>Đỏ · {actual.red.map(name).join(", ")}</p>
          </>
        )}
        <details>
          <summary>{ctx.locks.length} tướng khóa từ ván trước</summary>
          {ctx.locks.map((l) => (
            <p key={l.championId}>
              {name(l.championId)} · Ván {l.game} · {l.side === "BLUE" ? "Xanh" : "Đỏ"}
            </p>
          ))}
        </details>
        {ctx.missingGames.length > 0 && (
          <p>Chỉ mô phỏng · thiếu lượt chọn thực tế ván {ctx.missingGames.join(", ")}.</p>
        )}
        {s.revision > 0 && (
          <Link scroll={false} href={url + "?game=" + game + "&revision=" + (s.revision - 1)}>Phiên bản lịch sử trước</Link>
        )}
        {archive && <Link scroll={false} href={url + "?game=" + game}>Mở lịch sử hiện tại</Link>}
      </section>
      {!archive && (
        <>
          <GameForms key={game + "-" + s.revision} series={s} game={game} />
          {drafts.length > 0 && (
            <section className="panel">
              <h2>Kịch bản ván {game}</h2>
              <ul>
                {drafts.map((d) => (
                  <li key={d.id}>
                    <Link href={base + "/drafts?draft=" + d.id}>
                      {d.ownSide === "BLUE" ? "Xanh" : "Đỏ"} · Lịch sử {d.historyRevision} ·{" "}
                      {d.id.slice(0, 8)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
