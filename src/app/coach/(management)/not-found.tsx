import Link from "next/link";

export default function NotFound() {
  return <section className="panel"><h1>Không tìm thấy hồ sơ</h1><Link href="/coach/teams">Về danh sách đội</Link></section>;
}
