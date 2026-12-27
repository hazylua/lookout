import type { ApiError, ApiErrorCode, ApiFailure } from "../../shared/api";

const LONGEST_JSON = 1024 * 1024;

export function reply(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "no-store");
  return Response.json(data, { ...init, headers });
}

export function done(headers?: HeadersInit): Response {
  return new Response(null, { status: 204, ...(headers === undefined ? {} : { headers }) });
}

export function refuse(
  status: number,
  code: ApiErrorCode,
  rest: Omit<ApiError, "code"> = {},
): Response {
  return reply({ error: { code, ...rest } } satisfies ApiFailure, { status });
}

export async function readFields(request: Request): Promise<Readonly<Record<string, unknown>>> {
  if (Number(request.headers.get("content-length") ?? 0) > LONGEST_JSON) return {};
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null ? { ...body } : {};
  } catch {
    return {};
  }
}

export function readId(text: string | undefined): number | undefined {
  return /^[1-9]\d{0,4}$/.test(text ?? "") ? Number(text) : undefined;
}
