import { TeamAssignment } from "./team-assignment";
import { CreationDialog } from "../creation-dialog";
import { notFound } from "next/navigation";
import { pageCoach } from "../access";
import { getDb } from "@/lib/db";
import { AccountService } from "@/modules/auth/accounts";
import { AccountForm } from "../tournaments/forms";
export default async function Accounts() {
  const actor=await pageCoach();if(actor.role!=="ADMIN")notFound();
  const accounts=await new AccountService(getDb()).list(actor);
  const teams=await getDb().team.findMany({where:{kind:"HOME"},select:{id:true,name:true,coachId:true},orderBy:{name:"asc"}});
  return <div className="stack"><header className="creation-page-heading"><div><h1>Quản lý tài khoản</h1><p>Đổi quyền, khóa tài khoản hoặc đổi mật khẩu sẽ thu hồi các phiên đăng nhập của tài khoản đó.</p></div><CreationDialog title="Tạo tài khoản"><AccountForm/></CreationDialog></header>
    <section className="panel stack"><h2>Tài khoản hiện có</h2>{accounts.map((a)=><details key={a.id}><summary>{a.email} · {a.role} · {a.disabled?"Đã khóa":"Hoạt động"} · {teams.find(t=>t.coachId===a.id)?.name??"Chưa gán đội"}</summary><AccountForm account={a}/>{((a.role==="USER"&&!a.disabled)||teams.some(t=>t.coachId===a.id))&&<TeamAssignment accountId={a.id} currentTeamId={teams.find(t=>t.coachId===a.id)?.id??null} teams={teams}/>}</details>)}</section></div>;
}
