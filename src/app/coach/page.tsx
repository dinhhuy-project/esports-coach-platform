import "./coach.css";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookieName, currentCoach } from "@/modules/auth/session";
import { homeTeam } from "@/modules/teams/ownership";
import { SessionForm } from "./session-form";

export default async function CoachPage() {
  const coach = await currentCoach((await cookies()).get(cookieName)?.value);
  if (coach?.role === "ADMIN") redirect("/coach/accounts");
  const team = coach && await homeTeam(coach.id);
  return (
    <main className="coach-welcome">
      <div className="welcome-mark" aria-hidden="true">EC</div>
      <p className="welcome-eyebrow">ESPORTS COACH PLATFORM</p>
      <h1 className="text-3xl font-semibold">{coach ? "Không gian huấn luyện viên" : "Đăng nhập"}</h1>
      {coach && (
        <section className="welcome-account">
          <p>{coach.email}</p>
          {coach.isDemo && <p className="mt-2 text-amber-300">Tài khoản DEMO</p>}
          <p className="mt-4">{team ? team.name : "Chưa có đội nhà."}</p>
          <nav aria-label="Quản lý" className="welcome-links">
            <Link href={team ? "/coach/teams/" + team.id : "/coach/teams"}>Đội của tôi</Link>
            <Link href="/coach/preparations">Chuẩn bị trận</Link>
            <Link href="/coach/players">Cầu thủ</Link>
          </nav>
        </section>
      )}
      <SessionForm key={coach?.id ?? "guest"} signedIn={Boolean(coach)} />
    </main>
  );
}
