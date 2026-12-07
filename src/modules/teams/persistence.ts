import { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";

export async function writeResource<T>(write: () => Promise<T>, duplicate: string) {
  try {
    return await write();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new ApiError(409, "DUPLICATE", duplicate);
      if (error.code === "P2003") {
        throw new ApiError(409, "RESOURCE_IN_USE", "Dữ liệu có liên kết. Hãy giữ lại hồ sơ và lịch sử.");
      }
    }
    throw error;
  }
}
