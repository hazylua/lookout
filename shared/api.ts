import type { StreamFailureCode } from "./streams";

export type ApiErrorCode =
  | StreamFailureCode
  | "signedOut"
  | "wrongPassword"
  | "passwordLength"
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
  | "zoneSettings"
  | "soundMissing"
  | "soundInUse"
  | "soundFormat"
  | "soundSize"
  | "eventMissing"
  | "keptDays";

export type ApiError = { code: ApiErrorCode; detail?: string; retryAt?: number };
export type ApiFailure = { error: ApiError };
