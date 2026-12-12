"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/coach/preparations", label: "Chuẩn bị trận", icon: "M4 4h16v16H4z M8 9h8 M8 13h8 M8 17h5" },
  { href: "/coach/teams", label: "Danh sách đội", icon: "M3 20V6l6-3 6 3v14 M9 3v17 M15 10l6-3v13 M2 20h20" },
  { href: "/coach/players", label: "Cầu thủ", icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0" },
  { href: "/coach/sync", label: "Đồng bộ", icon: "M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 13 3 M18 18A8 8 0 0 1 5 15" },
];

export function Sidebar({ email, isDemo }: { email: string; isDemo: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="coach-sidebar">
      <Link className="sidebar-brand" href="/coach" aria-label="Esports Coach Platform">
        <span className="brand-mark" aria-hidden="true">EC</span>
        <span>Esports Coach<small>Platform</small></span>
      </Link>
      <nav aria-label="Quản lý" className="sidebar-links">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
              <svg className="nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon}/></svg>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <Link className="sidebar-account" href="/coach" aria-label={"Tài khoản " + email}>
        <span className="account-avatar" aria-hidden="true">{email.slice(0, 1).toUpperCase()}</span>
        <span className="account-copy"><strong>Huấn luyện viên</strong><span title={email}>{email}</span>
          {isDemo && <small className="demo">DEMO</small>}
        </span>
      </Link>
    </aside>
  );
}
