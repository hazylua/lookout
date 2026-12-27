import type { ApiError, ApiFailure } from "../../shared/api";
import { t } from "../text";

export type RequestError = ApiError | { code: "offline" } | { code: "http"; status: number };
export type Answer<T> = { ok: true; data: T } | { ok: false; error: RequestError };

const signedOutListeners = new Set<() => void>();

export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => void signedOutListeners.delete(listener);
}

export function send<T = undefined>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Answer<T>> {
  return request<T>(path, {
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
}

export function upload<T>(path: string, file: File): Promise<Answer<T>> {
  return request<T>(path, { method: "POST", body: file });
}

async function request<T>(path: string, init: RequestInit): Promise<Answer<T>> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    return { ok: false, error: { code: "offline" } };
  }
  if (response.ok) {
    return { ok: true, data: (response.status === 204 ? undefined : await response.json()) as T };
  }
  const error = await readError(response);
  if (error.code === "signedOut") for (const listener of signedOutListeners) listener();
  return { ok: false, error };
}

async function readError(response: Response): Promise<RequestError> {
  const notFromLookout: Partial<ApiFailure> = {};
  const { error } = await (response.json() as Promise<Partial<ApiFailure>>).catch(
    () => notFromLookout,
  );
  return error ?? { code: "http", status: response.status };
}

export function describeError(error: RequestError): string {
  if (error.code === "http") return t("errors.http", { status: error.status });
  if (error.code === "throttled") {
    const time = new Date(("retryAt" in error && error.retryAt) || Date.now());
    const shown = time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return t("errors.throttled", { time: shown });
  }
  return t(`errors.${error.code}`, { detail: ("detail" in error && error.detail) || "" });
}
