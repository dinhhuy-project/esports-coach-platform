import {flexRules} from "@/config/flex-synergy";
import {ApiError} from "@/lib/api";
import { BackButton } from "../../../back-button";
import { resourceOwner } from "@/modules/auth/authorization";
import { formatDateTime } from "@/lib/datetime";
import Link from "next/link";
import { MatrixFilters } from "./matrix-filters";
import { FlexMatrix } from "./flex-matrix";
import { FlexSynergyService } from "@/modules/lineups/flex";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LineupService } from "@/modules/lineups/service";
import { filtersInput } from "@/modules/lineups/contracts";
import { getDb } from "@/lib/db";
import { listTeams, readTeam } from "@/modules/teams/ownership";
import { ownedPage, pageCoach } from "../../../access";
import { Matrix } from "./matrix";
import { Workbench } from "./workbench";
import "./lineups.css";

export default async function Lineups({ params, searchParams }: PageProps<"/coach/teams/[id]/lineups">) {
  const { id } = await params,
    query = await searchParams;
  const mode=z.enum(["solo","flex"]).safeParse(query.matrix??"flex");
  if(!mode.success)notFound();
  const team = await ownedPage(id, readTeam, "team");
  if (team.kind !== "HOME") notFound();
  const owner = await resourceOwner(await pageCoach(), "team", id, "write"),
    svc = new LineupService(getDb());
  const prepId = query.prep;
  if (prepId !== undefined && !z.uuid().safeParse(prepId).success) notFound();
  const prep = typeof prepId === "string" ? await ownedPage(prepId, (o, p) => svc.read(o, p)) : null;
  if (prep && prep.teamId !== id) notFound();
  const modeData=query.matrix===undefined&&prep?.confirmation?.queue===420?"solo":mode.data;
  const filter = filtersInput.safeParse({
    source: query.source ?? prep?.context?.source,
    patch: query.patch === "" ? null : (query.patch ?? prep?.context?.patch),
  });
  if (!filter.success) notFound();
  if (!prep && await getDb().teamRoster.count({where:{teamId:id,activeTo:null}})>6)
    return <section className="panel"><header><BackButton href={"/coach/teams/" + id} /><h1>Phối hợp và đội hình</h1></header><p>Chọn sáu người trong giải trước khi sinh phương án.</p><Link href="/coach/tournaments">Mở giải đấu →</Link></section>;
  const tabUrl=(matrix:"solo"|"flex")=>{
    const params=new URLSearchParams({matrix,source:filter.data.source,patch:filter.data.patch??""});
    if(prep)params.set("prep",prep.id);
    return "?"+params.toString();
  };
  const matrixTabs=<nav aria-label="Loại ma trận phối hợp" className="queue-tabs">
    <Link scroll={false} href={tabUrl("flex")} aria-current={modeData==="flex"?"page":undefined}>Ma trận Linh hoạt</Link>
    <Link scroll={false} href={tabUrl("solo")} aria-current={modeData==="solo"?"page":undefined}>Ma trận Đơn/đôi</Link>
  </nav>;
  const preparationLinks=prep&&<nav className="header-actions" aria-label="Điều hướng hồ sơ chuẩn bị">
    <Link href={"/coach/preparations/"+prep.id+"/tactics"}>Kế hoạch chiến thuật</Link>
    {prep.opponentId&&<Link href={"/coach/teams/"+prep.opponentId+"/scouting?prep="+prep.id+(prep.scoutingId?"&report="+prep.scoutingId:"")}>
      {prep.scoutingId?"Mở báo cáo đối thủ đã chốt":"Chọn báo cáo đối thủ cho hồ sơ"}</Link>}
  </nav>;
  if(modeData==="flex"){
    let flex;
    const saved=prep?.confirmation?.basis==="FLEX"?prep.confirmation:null;
    try{flex=saved?{...saved,version:flexRules.version,queue:440 as const,limit:20 as const,games:[]}:await new FlexSynergyService(getDb()).read(owner,id,filter.data,prep?.id);}
    catch(error){
      if(error instanceof ApiError&&error.status===404)notFound();
      if(error instanceof ApiError&&["LEGACY_PREPARATION","REGISTRATION_CHANGED","REGISTRATION_REQUIRED"].includes(error.code))
        return <div className="lineups stack">
          <header><BackButton href={prep?"/coach/preparations/"+prep.id:"/coach/teams/"+id}/><h1>Phối hợp và đội hình</h1></header>
          {matrixTabs}<section className="panel stack" role="alert"><h2>Chưa thể mở ma trận Flex</h2><p>{error.message}</p><Link href="/coach/tournaments">Mở giải đấu và kiểm tra đăng ký</Link></section>
        </div>;
      throw error;
    }
    return <div className="lineups stack">
      <header><BackButton href={prep?"/coach/preparations/"+prep.id:"/coach/teams/"+id}/><h1>Phối hợp và đội hình</h1></header>
      {matrixTabs}
      {preparationLinks}
      {!saved&&<MatrixFilters source={filter.data.source} patch={filter.data.patch} prep={prep?.id} matrix="flex"/>}
      {!saved&&<p className="muted">Flex là cơ sở chính để chọn đội hình. Ma trận Đơn/đôi hỗ trợ cân nhắc các bộ đôi.</p>}
      <FlexMatrix key={flex.asOf+"/"+prep?.revision} ctx={flex} prep={prep}/>
    </div>;
  }
  const live = prep?.confirmation?.queue===420 && prep.context ? prep.context : await svc.matrix(owner, id, filter.data, prep?.tournament?.home.roster.map((r) => r.playerId));
  const [history, teams] = await Promise.all([svc.list(owner, id), listTeams(owner)]);
  const ctx = prep?.context?.queue===420?prep.context:live,
    url = "/coach/teams/" + id + "/lineups";
  return (
    <div className="lineups stack">
      <header><BackButton href={prep ? "/coach/preparations/" + prep.id : "/coach/teams/" + id} />
        <h1>Phối hợp và đội hình</h1>
      </header>
      {prep && <Link href={"/coach/preparations/" + prep.id + "/tactics"}>Kế hoạch chiến thuật</Link>}
      {prep?.opponentId && <Link href={"/coach/teams/" + prep.opponentId + "/scouting?prep=" + prep.id + (prep.scoutingId ? "&report=" + prep.scoutingId : "")}>
        {prep.scoutingId ? "Mở báo cáo đối thủ đã chốt" : "Chọn báo cáo đối thủ cho hồ sơ"}
      </Link>}
      {matrixTabs}
      <p className="muted">Tham khảo bộ đôi Solo/Duo. Dùng tab Flex để phân tích phối hợp chung và chốt đội hình chính; phương án Solo là lựa chọn phụ khi HLV ưu tiên bộ đôi.</p>
      {!prep?.confirmation&&<MatrixFilters source={live.source} patch={live.patch} prep={prep?.id} matrix="solo"/>}
      {prep?.context?.queue===420 && <p>Ma trận của bản sinh đã lưu · {formatDateTime(ctx.asOf)}</p>}
      <Matrix key={ctx.asOf} ctx={ctx} />
      {prep?.confirmation?.queue!==440&&<fieldset disabled={Boolean(prep&&!prep.tournament)}><Workbench
        key={[prep?.id, prep?.revision, live.source, live.patch].join("/")}
        teamId={id}
        live={live}
        prep={prep}
        opponents={teams.filter((t) => t.kind === "OPPONENT")}
      /></fieldset>}
      <section className="panel">
        <div className="row">
          <h2>Hồ sơ đã lưu</h2>
          {prep && <Link href={url}>Hồ sơ mới</Link>}
        </div>
        {!history.length && <p>Chưa có hồ sơ chuẩn bị.</p>}
        {history.map((h) => (
          <p className="item" key={h.id}>
            <Link scroll={false} href={url + "?prep=" + h.id}>
              {h.selectedId ? "Đã xác nhận" : "Đang chuẩn bị"} · {h.opponent?.name ?? team.name} ·{" "}
              {formatDateTime(h.createdAt)}
            </Link>
          </p>
        ))}
      </section>
    </div>
  );
}
