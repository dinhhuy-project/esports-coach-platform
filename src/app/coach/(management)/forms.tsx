"use client";

import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { roles, type TeamData, type PlayerData, type RoleSelection } from "@/modules/teams/contracts";

type FormProps = {
  url: string; method: "POST" | "PATCH" | "DELETE"; label: string; busyLabel?: string; children?: ReactNode;
  payload: (values: FormData) => object;
  destination?: string | ((body: { team?: TeamData; player?: PlayerData }) => string);
};

function MutationForm({ url, method, label, busyLabel, payload, destination, children }: FormProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [generation, setGeneration] = useState(0);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = payload(new FormData(event.currentTarget));
    setError(""); setSaved(false);
    start(async () => {
      try {
        const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        const body = await response.json();
        if (!response.ok) {
          if (response.status === 401) { router.replace("/coach"); router.refresh(); return; }
          setError(body.error?.message ?? "Không thể lưu thay đổi.");
          return;
        }
        if (destination) router.push(typeof destination === "string" ? destination : destination(body));
        if (method === "POST") setGeneration((n) => n + 1);
        setSaved(true);
        router.refresh();
      } catch {
        setError("Chưa thể kết nối. Vui lòng thử lại.");
      }
    });
  }
  return <form onSubmit={submit}><fieldset key={generation} disabled={pending}>
    {children}
    <button className={method === "DELETE" ? "danger" : undefined} type="submit">{pending ? (busyLabel ?? "Đang lưu…") : label}</button>
  </fieldset>{error && <p role="alert">{error}</p>}{saved && <p role="status" className="ready">Đã lưu.</p>}</form>;
}

const value = (fields: FormData, name: string) => String(fields.get(name) ?? "").trim();

export function TeamForm({ team, hasHome = false }: { team?: TeamData; hasHome?: boolean }) {
  const kindId = useId();
  return <MutationForm url={team ? "/api/v1/teams/" + team.id : "/api/v1/teams"}
    method={team ? "PATCH" : "POST"} label={team ? "Lưu thông tin đội" : "Tạo đội"}
    destination={team ? undefined : (body) => "/coach/teams/" + body.team!.id}
    payload={(f) => ({ name: value(f, "name"), region: value(f, "region"), ...(!team && { kind: value(f, "kind") }) })}>
    <label>Tên đội<input name="name" required maxLength={80} defaultValue={team?.name} /></label>
    {!team && <div><label htmlFor={kindId}>Loại đội</label><select id={kindId} name="kind" defaultValue={hasHome ? "OPPONENT" : "HOME"}>
      {!hasHome && <option value="HOME">Đội nhà</option>}<option value="OPPONENT">Đối thủ</option>
    </select></div>}
    <label>Khu vực<input name="region" required maxLength={32} defaultValue={team?.region ?? "VN"} /></label>
  </MutationForm>;
}

function PlayerFields({ player }: { player?: PlayerData }) {
  return <div className="fields player-fields">
    <label>Tên hiển thị<input name="displayName" required maxLength={80} defaultValue={player?.displayName} /></label>
    <label>Game name<input name="gameName" disabled={Boolean(player)} required maxLength={64} defaultValue={player?.gameName} /></label>
    <label>Tag line<input name="tagLine" disabled={Boolean(player)} required maxLength={32} defaultValue={player?.tagLine} /></label>
    <label>Máy chủ LoL PC<input name="platform" disabled={Boolean(player)} required maxLength={16} defaultValue={player?.platform ?? "VN2"} /></label>
    {player && <label>PUUID<input name="puuid" disabled maxLength={128} defaultValue={player.puuid ?? ""} /></label>}
  </div>;
}
const playerValues = (f: FormData) => ({
  displayName: value(f, "displayName"), gameName: value(f, "gameName"), tagLine: value(f, "tagLine"),
  platform: value(f, "platform"), puuid: value(f, "puuid") || null,
});

export function PlayerForm({ player }: { player?: PlayerData }) {
  return <MutationForm url={player ? "/api/v1/players/" + player.id : "/api/v1/players"}
    method={player ? "PATCH" : "POST"} label={player ? "Lưu hồ sơ" : "Tạo hồ sơ"}
    busyLabel={player ? undefined : "Đang xác minh tài khoản Riot…"}
    payload={player ? (f) => ({ displayName: value(f, "displayName") }) : playerValues}
    destination={player ? undefined : (body) => "/coach/players/" + body.player!.id}>
    {!player && <p className="muted">Xác minh Riot ID và lấy avatar, cấp độ, hạng trước khi tạo hồ sơ.</p>}
    <PlayerFields player={player} />
  </MutationForm>;
}

function RoleFields({ initial, opponent }: { initial?: RoleSelection; opponent?: boolean }) {
  const primaryId = useId();
  const [primary, setPrimary] = useState<string>(initial?.primaryRole ?? (opponent ? "" : "TOP"));
  return <>
    <div><label htmlFor={primaryId}>Vai trò chính</label><select id={primaryId} name="primaryRole" value={primary}
      onChange={(e) => setPrimary(e.target.value)}>
      {opponent && <option value="">Chưa rõ vai trò</option>}
      {roles.map((r) => <option key={r}>{r}</option>)}
    </select></div>
    <fieldset disabled={!primary}><legend>Vai trò phụ</legend><div className="choices">
      {roles.filter((r) => r !== primary).map((r) => <label key={r}>
        <input type="checkbox" name="secondary" value={r} defaultChecked={initial?.eligibleRoles.includes(r)} />{r}
      </label>)}
    </div></fieldset>
  </>;
}
const roleValues = (f: FormData) => ({
  primaryRole: value(f, "primaryRole") || null, eligibleRoles: value(f, "primaryRole") ? [value(f, "primaryRole"), ...f.getAll("secondary").map(String)] : [],
});

export function AddMemberForm({ teamId, available, opponent }: { teamId: string; available: PlayerData[]; opponent?: boolean }) {
  const sourceId = useId();
  const playerId = useId();
  const [choice, setSource] = useState(available.length ? "existing" : "new");
  const source = available.length ? choice : "new";
  return <MutationForm url={"/api/v1/teams/" + teamId + "/roster"} method="POST" label="Thêm vào đội"
    payload={(f) => ({ ...roleValues(f), ...(source === "new" ? { player: playerValues(f) } : { playerId: value(f, "playerId") }) })}>
    <div><label htmlFor={sourceId}>Nguồn hồ sơ</label><select id={sourceId} value={source} onChange={(e) => setSource(e.target.value)}>
      <option value="new">Tạo cầu thủ mới</option><option value="existing" disabled={!available.length}>Chọn cầu thủ đã có</option>
    </select></div>
    {source === "new" ? <PlayerFields /> : <div><label htmlFor={playerId}>Cầu thủ đã có</label><select id={playerId} name="playerId" required defaultValue="">
      <option value="" disabled>Chọn cầu thủ</option>
      {available.map((p) => <option key={p.id} value={p.id}>{p.displayName} · {p.gameName}#{p.tagLine}</option>)}
    </select></div>}
    <RoleFields opponent={opponent} />
  </MutationForm>;
}

export function MemberActions({ url, membershipId, initial, opponent }: { url: string; membershipId: string; initial: RoleSelection; opponent?: boolean }) {
  return <details><summary>Quản lý vai trò</summary>
    <MutationForm url={url} method="PATCH" label="Lưu vai trò" payload={(f) => ({ membershipId, ...roleValues(f) })}>
      <RoleFields initial={initial} opponent={opponent} />
    </MutationForm>
    <MutationForm url={url} method="DELETE" label="Rút khỏi đội" payload={() => ({ membershipId })} />
  </details>;
}

export function DeleteForm({ url, destination, label }: { url: string; destination: string; label: string }) {
  return <details className="danger-disclosure"><summary>{label}</summary><MutationForm url={url} method="DELETE" label={"Xác nhận " + label.toLowerCase()}
    destination={destination} payload={() => ({})}><p>Chỉ có thể xóa khi hồ sơ chưa có liên kết dữ liệu.</p></MutationForm></details>;
}
