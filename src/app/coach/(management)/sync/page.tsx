import Link from "next/link";
import { Directory } from "../directory";
import { getDb } from "@/lib/db";
import { pageCoach } from "../access";
import { CatalogRefresh } from "./catalog-refresh";

export default async function SyncPage() {
  const { id: ownerId } = await pageCoach();
  const db = getDb();
  const [players, catalog] = await Promise.all([
    db.player.findMany({ where: { OR:[{ownerId},{rosters:{some:{activeTo:null,team:{coachId:ownerId}}}}] }, select: { id: true, displayName: true, gameName: true, tagLine: true, platform: true },
      orderBy: [{ displayName: "asc" }, { id: "asc" }] }),
    db.champion.groupBy({ by: ["catalogVersion"], _count: true, orderBy: { catalogVersion: "desc" } }),
  ]);
  return <><header><h1>Đồng bộ Riot</h1></header><div className="columns">
    <section className="panel"><h2>Lịch sử Solo/Duo theo cầu thủ</h2>
      {!players.length && <Link href="/coach/players">Thêm hồ sơ cầu thủ</Link>}
      <Directory label="cầu thủ đồng bộ" empty="Chưa có hồ sơ cầu thủ." entries={players.map((p)=>({
        id:p.id,title:p.displayName,subtitle:p.gameName+"#"+p.tagLine,badge:p.platform,href:"/coach/players/"+p.id,
      }))} />
    </section><section className="panel stack"><h2>Danh mục Data Dragon</h2>
      {!catalog.length && <p>Chưa có dữ liệu tướng.</p>}
      {catalog.map((c) => <p key={c.catalogVersion}>Phiên bản {c.catalogVersion} · {c._count} tướng</p>)}
      <CatalogRefresh />
    </section></div>
    <footer className="muted mt-6 text-sm">Riot Games không chứng thực Esports Coach Platform. Nội dung ứng dụng không phản ánh quan điểm của Riot Games
      hay những người chính thức tham gia sản xuất hoặc quản lý các sản phẩm của Riot Games. Riot Games và các tài sản liên quan là nhãn hiệu
      hoặc nhãn hiệu đã đăng ký của Riot Games, Inc.</footer></>;
}
