import type { StreamFailureCode } from "./streams";

export type ApiErrorCode =
  | StreamFailureCode
  | "signedOut"
  | "wrongPassword"
  | "throttled"
  | "missing"
  | "nameLength"
  | "address"
  | "addressMasked"
  | "refused";

export type ApiError = { code: ApiErrorCode; detail?: string; retryAt?: number };
export type ApiFailure = { error: ApiError };
