"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CreationDialog } from "../../../creation-dialog";
import type { SeriesView } from "@/modules/series/service";
import { fearlessContext } from "@/engines/draft/fearless";

async function send(url: string, method: string, data: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error?.message ?? "Không thể lưu series.");
  return body;
}
const message = (e: unknown) => (e instanceof Error ? e.message : "Lỗi kết nối.");
export function NewSeries({ prep, bestOf }: { prep: string; bestOf?: number }) {
  const router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="draft-new"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          const s = await send("/api/v1/series", "POST", {
            preparationId: prep,
            bestOf: bestOf ?? Number(f.get("bestOf")),
          });
          router.push("/coach/preparations/" + prep + "/series/" + s.id);
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Thể thức series
        <select name="bestOf" defaultValue={bestOf ?? 3} disabled={Boolean(bestOf)}>
          {[1, 3, 5].map((n) => (
            <option key={n} value={n}>
              BO{n}
            </option>
          ))}
        </select>
      </label>
      <button disabled={busy}>Tạo series Fearless</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export function GameForms({ series: s, game }: { series: SeriesView; game: number }) {
  const router = useRouter(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const old = s.games[game - 1],
    ctx = fearlessContext(s.bestOf, game, s.games),
    locked = new Set(ctx.locks.map((l) => l.championId));
  const choices = s.catalog.filter((c) => !locked.has(c.id));
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <CreationDialog title={"Tạo draft ván "+game} triggerLabel={"Mở draft ván "+game}><form
        className="draft-new"
        onSubmit={(e) => {
          e.preventDefault();
          const ownSide = new FormData(e.currentTarget).get("side");
          void run(async () => {
            const d = await send("/api/v1/drafts", "POST", {
              preparationId: s.preparationId,
              ownSide,
              series: { id: s.id, gameNumber: game, expectedRevision: s.revision },
            });
            router.push("/coach/preparations/" + s.preparationId + "/drafts?draft=" + d.id);
          });
        }}
      >
        <label>
          Bên nhà trong kịch bản
          <select name="side">
            <option value="BLUE">Xanh</option>
            <option value="RED">Đỏ</option>
          </select>
        </label>
        <button disabled={busy}>Mở draft ván {game}</button>
      </form></CreationDialog>
      {ctx.missingGames.length === 0 && (
        <details className="panel">
          <summary>{old ? "Hiệu chỉnh lượt chọn thực tế" : "Ghi nhận lượt chọn thực tế"}</summary>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void run(async () => {
                const value = (side: string) =>
                  Array.from({ length: 5 }, (_, i) => Number(data.get(side + i)));
                await send("/api/v1/series/" + s.id + "/games/" + game + "/picks", "PUT", {
                  expectedRevision: s.revision,
                  operation: old ? "CORRECT" : "REGISTER",
                  confirmedActual: data.get("actual") === "on",
                  picks: { ownSide: data.get("ownSide"), blue: value("blue"), red: value("red") },
                });
                router.refresh();
              });
            }}
          >
            <label>
              Bên nhà thực tế
              <select name="ownSide" defaultValue={old?.ownSide ?? "BLUE"}>
                <option value="BLUE">Xanh</option>
                <option value="RED">Đỏ</option>
              </select>
            </label>
            <div className="draft-sides">
              {(["blue", "red"] as const).map((side) => (
                <fieldset key={side}>
                  <legend>{side === "blue" ? "Bên xanh" : "Bên đỏ"}</legend>
                  {Array.from({ length: 5 }, (_, i) => (
                    <label key={i}>
                      {side === "blue" ? "Xanh" : "Đỏ"} {i + 1}
                      <select required name={side + i} defaultValue={old?.[side][i] ?? ""}>
                        <option value="">Chọn tướng</option>
                        {choices.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            {old && game < s.bestOf && (
              <p>
                Thay đổi ván {game} sẽ làm mất hiệu lực các draft ván sau và yêu cầu xác nhận lại lượt chọn
                thực tế từ ván {game + 1}. Bản lịch sử vẫn xem được.
              </p>
            )}
            <label>
              <input type="checkbox" name="actual" required />{" "}
              {old
                ? "Tôi xác nhận hiệu chỉnh lịch sử thực chiến."
                : "Tôi xác nhận mười tướng này đã được sử dụng trong ván thực tế."}
            </label>
            <button disabled={busy}>{old ? "Lưu hiệu chỉnh" : "Xác nhận ván thực tế"}</button>
          </form>
        </details>
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={() => window.location.reload()}>Tải lại series</button>
        </p>
      )}
    </>
  );
}
