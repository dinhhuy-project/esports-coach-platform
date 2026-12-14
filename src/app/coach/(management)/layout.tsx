import { Sidebar } from "./sidebar";
import type { ReactNode } from "react";
import { pageCoach } from "./access";
import "./management.css";
import "./polish.css";

export default async function ManagementLayout({ children }: { children: ReactNode }) {
  const coach = await pageCoach();
  return (
    <div className="squad">
      <Sidebar email={coach.email} isDemo={coach.isDemo} role={coach.role} />
      <main>{children}</main>
    </div>
  );
}
