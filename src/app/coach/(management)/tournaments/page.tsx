import Link from "next/link";
import { pageCoach } from "../access";
import { getDb } from "@/lib/db";
import { TournamentService } from "@/modules/tournaments/service";
import { tournamentRules } from "@/modules/tournaments/contracts";
import { RulesSummary } from "./forms";
import { CreateTournament } from "./create-tournament";
export default async function Tournaments() {
  const actor=await pageCoach(), rows=await new TournamentService(getDb()).list();
  return <div className="stack"><header className="creation-page-heading"><div><h1>Giải đấu</h1><p>Đăng ký sáu tuyển thủ đủ điều kiện trước khi bắt đầu chuẩn bị trận.</p></div>
    {actor.role==="ADMIN"&&<CreateTournament/>}</header>
    <section className="panel stack"><h2>Các giải đấu</h2>{!rows.length&&<p>Chưa có giải. Admin cần tạo giải và cấu hình quy tắc.</p>}
      {rows.map((t)=><article className="item stack" key={t.id}><Link href={"/coach/tournaments/"+t.id}><strong>{t.name}</strong> →</Link><RulesSummary rules={tournamentRules.parse(t.rules)}/></article>)}</section>
  </div>;
}
