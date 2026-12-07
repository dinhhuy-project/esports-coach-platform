import Link from "next/link";
import type { ReactNode } from "react";
import { pageCoach } from "./access";
import "./management.css";

export default async function ManagementLayout({ children }: { children: ReactNode }) {
  const coach = await pageCoach();
  return (
    <div className="squad">
      <aside>
        <Link className="brand" href="/coach">Esports Coach <span>Platform</span></Link>
        <nav aria-label="Quản lý">
          <Link href="/coach/teams">Danh sách đội</Link>
          <Link href="/coach/players">Cầu thủ</Link>
          <Link href="/coach/sync">Đồng bộ</Link>
        </nav>
        <div className="identity">
          {coach.isDemo && <strong className="demo">DEMO</strong>}
          <Link href="/coach">{coach.email}</Link>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
