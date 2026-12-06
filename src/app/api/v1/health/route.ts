import { getDb } from "@/lib/db";
import { ApiError, errorResponse, json } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getDb().$queryRaw`SELECT 1`;
    return json({ status: "ready" });
  } catch {
    return errorResponse(new ApiError(503, "DATABASE_UNAVAILABLE", "Chưa thể kết nối cơ sở dữ liệu."));
  }
}
