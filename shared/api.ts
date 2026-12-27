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
  | "noChannel"
  | "refused"
  | "zoneMissing"
  | "zoneShape"
  | "zoneCount"
  | "zoneSettings";

export type ApiError = { code: ApiErrorCode; detail?: string; retryAt?: number };
export type ApiFailure = { error: ApiError };
