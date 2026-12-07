import { cookies } from "next/headers";
import Link from "next/link";
import { cookieName, currentCoach } from "@/modules/auth/session";
import { homeTeam } from "@/modules/teams/ownership";
import { SessionForm } from "./session-form";

export default async function CoachPage() {
  const coach = await currentCoach((await cookies()).get(cookieName)?.value);
  const team = coach && await homeTeam(coach.id);
  return (
    <main className="mx-auto max-w-lg px-6 py-20">
      <h1 className="text-3xl font-semibold">{coach ? "Không gian huấn luyện viên" : "Đăng nhập"}</h1>
      {coach && (
        <section className="my-6 rounded border border-slate-700 bg-slate-900 p-5">
          <p>{coach.email}</p>
          {coach.isDemo && <p className="mt-2 text-amber-300">Tài khoản DEMO</p>}
          <p className="mt-4">{team ? team.name : "Chưa có đội nhà."}</p>
          <nav aria-label="Quản lý" className="mt-5 flex flex-wrap gap-5 text-sky-300 underline">
            <Link href={team ? "/coach/teams/" + team.id : "/coach/teams"}>Đội của tôi</Link>
            <Link href="/coach/players">Cầu thủ</Link>
          </nav>
        </section>
      )}
      <SessionForm key={coach?.id ?? "guest"} signedIn={Boolean(coach)} />
    </main>
  );
}
