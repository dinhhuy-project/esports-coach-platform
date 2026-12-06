import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl items-center px-6 py-16 sm:px-12">
      <section className="border-l-2 border-sky-400 pl-6 sm:pl-10">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Esports Coach Platform</h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">
          Không gian chuẩn bị trước trận cho huấn luyện viên Liên Minh Huyền Thoại PC.
        </p>
        <div className="mt-8">
          <Link href="/coach" className="rounded bg-sky-300 px-4 py-2 font-medium text-slate-950 hover:bg-sky-200">
            Không gian huấn luyện viên
          </Link>
        </div>
        <a
          href="/api/v1/health"
          className="mt-8 inline-block rounded-sm text-sm font-medium text-sky-300 underline underline-offset-4 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Kiểm tra kết nối cơ sở dữ liệu
        </a>
      </section>
    </main>
  );
}
