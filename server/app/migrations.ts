import type { Migration } from "../shared/database";

export const MIGRATIONS: readonly Migration[] = [
  {
    id: "0001_sign_in_and_streams",
    sql: `
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE sign_in_attempts (
        id INTEGER PRIMARY KEY,
        address TEXT NOT NULL,
        succeeded INTEGER NOT NULL,
        attempted_at INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE streams (
        id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id BETWEEN 1 AND 65535),
        name TEXT NOT NULL,
        address TEXT NOT NULL,
        detection_address TEXT,
        transport TEXT NOT NULL CHECK (transport IN ('tcp', 'udp')),
        codec TEXT NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        fps REAL,
        converted INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      ) STRICT;
    `,
  },
];
