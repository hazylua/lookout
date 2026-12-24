import type { Database } from "bun:sqlite";

import type { FailedSignIn } from "./rules";

const PASSWORD_HASH = "password_hash";

export function findPasswordHash(database: Database): string | undefined {
  return database
    .query<{ value: string }, [string]>("SELECT value FROM settings WHERE key = ?")
    .get(PASSWORD_HASH)?.value;
}

export function replacePassword(database: Database, hash: string) {
  database
    .transaction(() => {
      database
        .query("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)")
        .run(PASSWORD_HASH, hash);
      database.run("DELETE FROM sessions");
      database.run("DELETE FROM sign_in_attempts");
    })
    .immediate();
}

export function insertSession(
  database: Database,
  tokenHash: string,
  now: number,
  expiresAt: number,
) {
  database.query("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  database
    .query("INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)")
    .run(tokenHash, now, expiresAt);
}

export function findSessionEnd(database: Database, tokenHash: string): number | undefined {
  return database
    .query<{ expires_at: number }, [string]>("SELECT expires_at FROM sessions WHERE token_hash = ?")
    .get(tokenHash)?.expires_at;
}

export function updateSessionEnd(database: Database, tokenHash: string, expiresAt: number) {
  database
    .query("UPDATE sessions SET expires_at = ? WHERE token_hash = ?")
    .run(expiresAt, tokenHash);
}

export function deleteSession(database: Database, tokenHash: string) {
  database.query("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

export function insertFailedAttempt(database: Database, address: string, now: number): number {
  return Number(
    database
      .query("INSERT INTO sign_in_attempts (address, succeeded, attempted_at) VALUES (?, 0, ?)")
      .run(address, now).lastInsertRowid,
  );
}

export function markAttemptSucceeded(database: Database, id: number) {
  database.query("UPDATE sign_in_attempts SET succeeded = 1 WHERE id = ?").run(id);
}

export function deleteAttemptsBefore(database: Database, time: number) {
  database.query("DELETE FROM sign_in_attempts WHERE attempted_at < ?").run(time);
}

export function listFailedSignIns(database: Database): FailedSignIn[] {
  return database
    .query<FailedSignIn, []>(
      "SELECT address, attempted_at AS attemptedAt FROM sign_in_attempts WHERE succeeded = 0",
    )
    .all();
}
