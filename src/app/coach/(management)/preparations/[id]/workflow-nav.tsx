import type { ReactNode } from "react";
import Link from "next/link";
export function WorkflowNav({id,children}:{id:string;children?:ReactNode}) {
  return <nav className="header-actions" aria-label="Luồng chuẩn bị trận">{children}
    <Link href={"/coach/preparations/"+id+"/tactics"}>Chiến thuật</Link>
    <Link href={"/coach/preparations/"+id+"/drafts"}>Draft Studio</Link></nav>;
}
