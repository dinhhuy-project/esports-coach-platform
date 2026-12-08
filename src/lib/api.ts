import { NextResponse } from "next/server";
import { z } from "zod";

export const apiErrorSchema = z.strictObject({
  error: z.strictObject({ code: z.string(), message: z.string() }),
  requestId: z.uuid(),
});

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(error: ApiError) {
  const body: z.infer<typeof apiErrorSchema> = {
    error: { code: error.code, message: error.message },
    requestId: crypto.randomUUID(),
  };
  return json(body, error.status);
}

export async function api(action: () => Promise<Response>) {
  try {
    return await action();
  } catch (error) {
    return errorResponse(error instanceof ApiError ? error :
      new ApiError(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu."));
  }
}

export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError(422, "INVALID_INPUT", "Dữ liệu chưa hợp lệ.");
  return result.data;
}

export async function readMutation<T>(request: Request, schema: z.ZodType<T>, maxBytes = 4096): Promise<T> {
  // Next can normalize a loopback URL to localhost. Host retains the browser's authority.
  const url = new URL(request.url);
  const authority = request.headers.get("host") ?? url.host;
  if (request.headers.get("origin") !== `${url.protocol}//${authority}`) {
    throw new ApiError(403, "INVALID_ORIGIN", "Nguồn yêu cầu không hợp lệ.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "EXPECTED_JSON", "Yêu cầu cần dùng application/json.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "INVALID_JSON", "Thiếu nội dung JSON.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, "BODY_TOO_LARGE", "Nội dung quá dài.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Nội dung JSON chưa hợp lệ.");
  }
  return validate(schema, data);
}
