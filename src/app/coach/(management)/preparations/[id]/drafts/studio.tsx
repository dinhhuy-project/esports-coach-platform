"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { closeCreationDialog } from "../../../creation-dialog";
import { useState } from "react";
import { roles, type Role } from "@/config/player-analytics";
import {
  otherSide,
  picked,
  sides,
  standardTurns,
  type DraftSide,
  type Command,
} from "@/engines/draft/standard";
import type { DraftView } from "@/modules/drafts/service";

import { AdvicePanel } from "./advice";
import type { AdviceContext } from "@/engines/draft/advice";
import { championTag } from "@/config/draft-advice";
import { draftDemoChampions } from "@/config/demo-champions";
const localPortraits = new Set<number>(draftDemoChampions.map(([id]) => id));
const sideName = { BLUE: "Xanh", RED: "Đỏ" };
const kindName = { BAN: "Cấm", PICK: "Chọn" };
const path = (prep: string, draft: string) => "/coach/preparations/" + prep + "/drafts?draft=" + draft;
async function requestDraft(url: string, method: string, payload: unknown): Promise<DraftView> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error?.message ?? "Không lưu được bản draft.");
  return data;
}
const message = (error: unknown) => (error instanceof Error ? error.message : "Không kết nối được máy chủ.");
export function NewDraft({ preparationId, bestOf = 1 }: { preparationId: string; bestOf?: number }) {
  const router = useRouter();
  const [game, setGame] = useState(1);
  const [side, setSide] = useState<DraftSide>("BLUE"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="draft-new"
      onSubmit={async (e) => {
        e.preventDefault();
        const form=e.currentTarget;
        setBusy(true);
        setError("");
        try {
          const d = await requestDraft("/api/v1/drafts", "POST", { preparationId, ownSide: side, gameNumber: game });
          closeCreationDialog(form);
          router.push(path(preparationId, d.id), { scroll: false });
          router.refresh();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Bên đội nhà
        <select value={side} onChange={(e) => setSide(e.target.value as DraftSide)}>
          <option value="BLUE">Xanh · đi trước</option>
          <option value="RED">Đỏ · đi sau</option>
        </select>
      </label>
      <label>Ván đấu trong BO{bestOf}<select value={game} onChange={(e)=>setGame(Number(e.target.value))}>{Array.from({length:bestOf},(_,i)=><option key={i} value={i+1}>Ván {i+1}</option>)}</select></label>
      <button disabled={busy}>{busy ? "Đang tạo…" : "Tạo draft Standard"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
type Champion = DraftView["catalog"][number];
function Portrait({ champion: c, demo }: { champion: Champion; demo: boolean }) {
  const [failed, setFailed] = useState(false);
  if (
    failed ||
    (demo && !localPortraits.has(c.id)) ||
    (!demo && (!/^\d+\.\d+\.\d+$/.test(c.catalogVersion) || !/^\w+$/.test(c.slug)))
  )
    return (
      <span className="champ-initial" aria-hidden="true">
        {c.name.slice(0, 2)}
      </span>
    );
  return (
    <Image
      unoptimized
      width={32}
      height={32}
      alt=""
      onError={() => setFailed(true)}
      src={
        demo
          ? "/draft/16.24.1/" + c.id + ".png"
          : "https://ddragon.leagueoflegends.com/cdn/" + c.catalogVersion + "/img/champion/" + c.slug + ".png"
      }
    />
  );
}

function ChampionSlots({
  ids,
  catalog,
  demo,
  label,
}: {
  ids: number[];
  catalog: Champion[];
  demo: boolean;
  label: string;
}) {
  return (
    <ol className="draft-slots" aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => {
        const c = catalog.find((row) => row.id === ids[i]);
        return (
          <li key={i}>
            {c ? (
              <>
                <Portrait champion={c} demo={demo} />
                <span>{c.name}</span>
              </>
            ) : (
              <span aria-label={"Ô " + (i + 1) + " còn trống"}>—</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function DraftBoard({
  initial,
  context,
  starters,
  demo,
}: {
  demo: boolean;
  initial: DraftView;
  context: AdviceContext;
  starters: { role: Role; id: string; name: string }[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reset, setReset] = useState(false);
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("AVAILABLE");
  const { actions, catalog, assignments, revision, ownSide, tacticalRevision } = draft;
  const confirmed = tacticalRevision !== null,
    turn = standardTurns[actions.length];
  const lookup = new Map(catalog.map((c) => [c.id, c.name]));
  const used = new Map(actions.map((a) => [a.championId, a]));
  const series = draft.series,
    invalid = !!series?.invalidated,
    locked = new Map(series?.locks.map((l) => [l.championId, l]));
  const visible = catalog.filter(
    (c) =>
      c.name.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")) &&
      (filter === "ALL" ||
        (filter === "AVAILABLE"
          ? !used.has(c.id) && !locked.has(c.id)
          : filter === "LOCKED"
            ? locked.has(c.id)
            : used.get(c.id)?.kind === filter)),
  );
  async function change(command: Command) {
    setBusy(true);
    setError("");
    try {
      const updated = await requestDraft("/api/v1/drafts/" + draft.id, "PATCH", {
        expectedRevision: revision,
        command,
      });
      if (command.type === "CLONE") {
        router.push(path(updated.preparationId, updated.id), { scroll: false });
        router.refresh();
      } else setDraft(updated);
      setReset(false);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section className="draft-status panel" aria-live="polite">
        <div>
          <small>
            {draft.ruleset} · Phiên bản {revision}
          </small>
          <h2>
            {confirmed
              ? "Draft đã chốt"
              : turn
                ? "Lượt " +
                  (actions.length + 1) +
                  "/20 · " +
                  kindName[turn.kind] +
                  " · " +
                  sideName[turn.side]
                : "Đã đủ 20 lượt"}
          </h2>
        </div>
        <span>{busy ? "Đang lưu…" : actions.length + "/20 lượt đã lưu"}</span>
      </section>
      {series && (
        <section className="panel stack">
          <Link
            href={
              "/coach/preparations/" +
              draft.preparationId +
              "/series/" +
              series.id +
              "?game=" +
              series.gameNumber
            }
          >
            Series BO{series.bestOf} · Ván {series.gameNumber}
          </Link>
          {series.invalidated ? (
            <p role="status">
              Draft đã mất hiệu lực do cập nhật ván {series.invalidated.changedGame}. Tạo bản mới trong
              series.
            </p>
          ) : series.missingGames.length > 0 ? (
            <p>Chỉ mô phỏng · thiếu lượt chọn thực tế ván {series.missingGames.join(", ")}.</p>
          ) : null}
          <details>
            <summary>Khóa Fearless · {series.locks.length} tướng</summary>
            {series.locks.map((l) => (
              <p key={l.championId}>
                {lookup.get(l.championId)} · Ván {l.game} · {sideName[l.side]}
              </p>
            ))}
          </details>
        </section>
      )}
      {error && (
        <div role="alert" className="panel">
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>Tải lại bản đã lưu</button>
        </div>
      )}
      <div className="draft-sides">
        {sides.map((side) => {
          const picks = picked(actions, side),
            isHome = side === ownSide;
          const bans = actions.filter((a) => a.kind === "BAN" && a.side === side);
          return (
            <section key={side} className={"panel draft-side " + side.toLowerCase()}>
              <h2>
                {sideName[side]} · {isHome ? "Đội nhà" : "Đối thủ"}
              </h2>
              <h3>
                Cấm <small>{bans.length}/5</small>
              </h3>
              <ChampionSlots
                ids={bans.map((a) => a.championId)}
                catalog={catalog}
                demo={demo}
                label={"Lượt cấm bên " + sideName[side]}
              />
              <h3>
                Chọn <small>{picks.length}/5</small>
              </h3>
              <ChampionSlots
                ids={picks}
                catalog={catalog}
                demo={demo}
                label={"Lượt chọn bên " + sideName[side]}
              />
              <details open={actions.length === 20 || undefined}>
                <summary>Phân vai · {Object.keys(assignments[side]).length}/5</summary>
                {roles.map((role) => (
                  <label key={role} className="draft-role">
                    <span>
                      {role}
                      {isHome && <small>{starters.find((m) => m.role === role)?.name}</small>}
                    </span>
                    <select
                      aria-label={sideName[side] + " " + role}
                      disabled={busy || confirmed || invalid || !picks.length}
                      value={assignments[side][role] ?? ""}
                      onChange={(e) =>
                        void change({
                          type: "ASSIGN",
                          side,
                          role,
                          championId: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    >
                      <option value="">{isHome ? "Chưa gán" : "Chưa rõ"}</option>
                      {picks.map((id) => (
                        <option key={id} value={id}>
                          {lookup.get(id)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </details>
            </section>
          );
        })}
      </div>
      {!confirmed && turn && (
        <section className="panel stack">
          <h2>Danh mục tướng</h2>
          <div className="draft-filters">
            <label>
              Tìm tướng
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <label>
              Trạng thái
              <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="AVAILABLE">Còn khả dụng</option>
                <option value="ALL">Tất cả</option>
                {series && <option value="LOCKED">Khóa Fearless</option>}
                <option value="BAN">Đã cấm</option>
                <option value="PICK">Đã chọn</option>
              </select>
            </label>
          </div>
          <p className="catalog-note">
            {visible.length} tướng · Danh mục{" "}
            {Array.from(new Set(catalog.map((c) => c.catalogVersion))).join(", ")}
          </p>
          <div className="draft-catalog">
            {visible.map((c) => {
              const prior = used.get(c.id);
              const lock = locked.get(c.id);
              const label = lock
                ? "Khóa ván " + lock.game + " · " + sideName[lock.side]
                : prior
                  ? "Đã " + kindName[prior.kind].toLowerCase() + " · " + sideName[prior.side]
                  : kindName[turn.kind];
              return (
                <button
                  key={c.id}
                  disabled={busy || !!prior || !!lock || invalid}
                  aria-label={label + " " + c.name}
                  onClick={() => void change({ type: "PLAY", action: { ...turn, championId: c.id } })}
                >
                  <Portrait champion={c} demo={demo} />
                  <span>
                    {c.name}
                    {!championTag(c) && <small>Chưa có nhãn</small>}
                    {(prior || lock) && <small>{label}</small>}
                  </span>
                </button>
              );
            })}
          </div>
          {!visible.length && <p>Không có tướng khớp bộ lọc.</p>}
        </section>
      )}
      <AdvicePanel
        draft={draft}
        context={context}
        busy={busy}
        onPlay={(championId) => {
          if (turn) void change({ type: "PLAY", action: { ...turn, championId } });
        }}
      />
      <details className="panel">
        <summary>Lịch sử cấm/chọn ({actions.length}/20)</summary>
        {actions.length ? (
          <ol>
            {actions.map((a, i) => (
              <li key={i}>
                {i + 1}. {sideName[a.side]} · {kindName[a.kind]} · {lookup.get(a.championId)}
              </li>
            ))}
          </ol>
        ) : (
          <p>Chưa có lượt nào.</p>
        )}
      </details>
      <section className="panel stack">
        <div className="draft-controls">
          {!confirmed && (
            <>
              <button
                disabled={busy || invalid || !actions.length}
                onClick={() => void change({ type: "UNDO" })}
              >
                Hoàn tác lượt cuối
              </button>
              <button disabled={busy || invalid || !actions.length} onClick={() => setReset(true)}>
                Đặt lại bàn draft
              </button>
            </>
          )}
          <button disabled={busy || invalid} onClick={() => void change({ type: "CLONE" })}>
            Nhân bản
          </button>
          {!confirmed && !turn && (
            <button
              disabled={
                busy ||
                invalid ||
                !!series?.missingGames.length ||
                Object.keys(assignments[ownSide]).length !== 5
              }
              onClick={() => void change({ type: "CONFIRM" })}
            >
              Chốt draft
            </button>
          )}
        </div>
        {reset && (
          <div className="draft-controls">
            <p>Xóa các lượt và phân vai của bản đang chỉnh?</p>
            <button disabled={busy} onClick={() => void change({ type: "RESET" })}>
              Xác nhận đặt lại
            </button>
            <button disabled={busy} onClick={() => setReset(false)}>
              Giữ bản hiện tại
            </button>
          </div>
        )}
        {!confirmed && !turn && (
          <p>
            Gán đủ năm vai trò đội nhà để chốt. Các vai trò chưa rõ của bên{" "}
            {sideName[otherSide(ownSide)].toLowerCase()} có thể để trống.
          </p>
        )}
        {confirmed && (
          <Link href={"/coach/preparations/" + draft.preparationId + "/tactics?revision=" + tacticalRevision}>
            Xem chiến thuật từ bản draft này
          </Link>
        )}
      </section>
    </>
  );
}
