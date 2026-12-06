import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };

  try {
    await getDb().$queryRaw`SELECT 1`;
    return Response.json({ status: "ready" }, { headers });
  } catch {
    return Response.json(
      {
        error: { code: "DATABASE_UNAVAILABLE", message: "Chưa thể kết nối cơ sở dữ liệu." },
        requestId: crypto.randomUUID(),
      },
      { status: 503, headers },
    );
  }
}
