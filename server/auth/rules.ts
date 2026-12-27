import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../../shared/session";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

export const SESSION_LIFETIME_MS = 14 * DAY;

export function isLongEnough(password: string): boolean {
  const { length } = [...password];
  return length >= MIN_PASSWORD_LENGTH && password.length <= MAX_PASSWORD_LENGTH;
}

export type SignInLimit = { failures: number; windowMs: number };

export const SIGN_IN_LIMITS = {
  perAddress: { failures: 5, windowMs: 15 * MINUTE },
  overall: { failures: 30, windowMs: 60 * MINUTE },
} as const satisfies Record<string, SignInLimit>;

export type FailedSignIn = { address: string; attemptedAt: number };

export function shouldExtendSession(expiresAt: number, now: number): boolean {
  return expiresAt - now < SESSION_LIFETIME_MS / 2;
}

export function signInBlockedUntil(
  failures: readonly FailedSignIn[],
  address: string,
  now: number,
): number | undefined {
  const ends = [
    blockedUntil(
      failures.filter((failure) => failure.address === address),
      SIGN_IN_LIMITS.perAddress,
      now,
    ),
    blockedUntil(failures, SIGN_IN_LIMITS.overall, now),
  ].filter((end) => end !== undefined);
  return ends.length === 0 ? undefined : Math.max(...ends);
}

function blockedUntil(
  failures: readonly FailedSignIn[],
  limit: SignInLimit,
  now: number,
): number | undefined {
  const recent = failures
    .map((failure) => failure.attemptedAt)
    .filter((time) => time > now - limit.windowMs)
    .toSorted((a, b) => a - b);
  const oldestThatMustExpire = recent[recent.length - limit.failures];
  return oldestThatMustExpire === undefined ? undefined : oldestThatMustExpire + limit.windowMs;
}

type RequestSource = { host: string | null; origin: string | null };

export function isFromThisSite({ host, origin }: RequestSource): boolean {
  if (origin === null) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function isLocalHost(host: string | null): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host ?? "");
}
