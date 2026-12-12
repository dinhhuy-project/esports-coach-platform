import Link from "next/link";
export function WorkflowNav({id}:{id:string}) {
  return <nav className="workflow-nav row" aria-label="Luồng chuẩn bị trận">
    <Link href={"/coach/preparations/"+id}>Tiến độ chuẩn bị trận</Link>
    <Link href={"/coach/preparations/"+id+"/tactics"}>Chiến thuật</Link>
    <Link href={"/coach/preparations/"+id+"/drafts"}>Draft Studio</Link></nav>;
}
