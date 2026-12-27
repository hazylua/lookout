import type { Database } from "bun:sqlite";
import { createHash, randomBytes } from "node:crypto";

import { MAX_PASSWORD_LENGTH } from "../../shared/session";
import {
  isLongEnough,
  SESSION_LIFETIME_MS,
  shouldExtendSession,
  SIGN_IN_LIMITS,
  signInBlockedUntil,
} from "./rules";
import {
  deleteAttemptsBefore,
  deleteSession,
  findPasswordHash,
  findSessionEnd,
  insertFailedAttempt,
  insertSession,
  listFailedSignIns,
  markAttemptSucceeded,
  replacePassword,
  updateSessionEnd,
} from "./store";

export type SignInResult =
  | { ok: true; token: string }
  | { ok: false; code: "wrongPassword" }
  | { ok: false; code: "throttled"; retryAt: number };

export type PasswordResult = SignInResult | { ok: false; code: "passwordLength" };

type Attempt = { password: string; address: string; now: number };
type PasswordChange = Attempt & { next: string; needsCurrent: boolean };

export async function setPassword(database: Database, password: string) {
  replacePassword(database, await Bun.password.hash(password, "argon2id"));
}

export function hasPassword(database: Database): boolean {
  return findPasswordHash(database) !== undefined;
}

export async function signIn(database: Database, attempt: Attempt): Promise<SignInResult> {
  const refusal = await refuseWrongPassword(database, attempt);
  return refusal ?? { ok: true, token: startSession(database, attempt.now) };
}

export async function changePassword(
  database: Database,
  { next, needsCurrent, ...current }: PasswordChange,
): Promise<PasswordResult> {
  if (!isLongEnough(next)) return { ok: false, code: "passwordLength" };
  if (needsCurrent && hasPassword(database)) {
    const refusal = await refuseWrongPassword(database, current);
    if (refusal !== undefined) return refusal;
  }
  await setPassword(database, next);
  return { ok: true, token: startSession(database, current.now) };
}

async function refuseWrongPassword(
  database: Database,
  { password, address, now }: Attempt,
): Promise<Extract<SignInResult, { ok: false }> | undefined> {
  deleteAttemptsBefore(database, now - SIGN_IN_LIMITS.overall.windowMs);
  const retryAt = signInBlockedUntil(listFailedSignIns(database), address, now);
  if (retryAt !== undefined) return { ok: false, code: "throttled", retryAt };

  const attempt = insertFailedAttempt(database, address, now);
  const hash = findPasswordHash(database);
  const matches =
    hash !== undefined &&
    password.length <= MAX_PASSWORD_LENGTH &&
    (await Bun.password.verify(password, hash));
  if (!matches) return { ok: false, code: "wrongPassword" };
  markAttemptSucceeded(database, attempt);
  return undefined;
}

function startSession(database: Database, now: number): string {
  const token = randomBytes(32).toString("base64url");
  insertSession(database, hashToken(token), now, now + SESSION_LIFETIME_MS);
  return token;
}

export function isSignedIn(database: Database, tokenHash: string, now: number): boolean {
  const expiresAt = findSessionEnd(database, tokenHash);
  if (expiresAt === undefined) return false;
  if (expiresAt <= now) {
    deleteSession(database, tokenHash);
    return false;
  }
  if (shouldExtendSession(expiresAt, now)) {
    updateSessionEnd(database, tokenHash, now + SESSION_LIFETIME_MS);
  }
  return true;
}

export function signOut(database: Database, tokenHash: string) {
  deleteSession(database, tokenHash);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
