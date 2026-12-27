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
  {
    id: "0002_zones",
    sql: `
      CREATE TABLE zones (
        id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id BETWEEN 1 AND 65535),
        stream_id INTEGER NOT NULL REFERENCES streams (id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        points TEXT NOT NULL,
        color TEXT NOT NULL,
        sensitivity INTEGER NOT NULL,
        cooldown INTEGER NOT NULL,
        enabled INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX zones_of_stream ON zones (stream_id);
      CREATE TABLE tags (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE
      ) STRICT;
      CREATE TABLE zone_tags (
        zone_id INTEGER NOT NULL REFERENCES zones (id) ON DELETE CASCADE,
        tag_id INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        PRIMARY KEY (zone_id, tag_id)
      ) STRICT, WITHOUT ROWID;
    `,
  },
  {
    id: "0003_sounds_and_events",
    sql: `
      CREATE TABLE sounds (
        id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id BETWEEN 1 AND 65535),
        name TEXT NOT NULL,
        file TEXT NOT NULL UNIQUE,
        format TEXT NOT NULL,
        created_at INTEGER NOT NULL
      ) STRICT;
      ALTER TABLE zones ADD COLUMN sound_id INTEGER REFERENCES sounds (id) ON DELETE SET NULL;
      CREATE INDEX zones_with_sound ON zones (sound_id) WHERE sound_id IS NOT NULL;
      ALTER TABLE streams ADD COLUMN muted INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stream_id INTEGER NOT NULL,
        zone_id INTEGER NOT NULL,
        stream_name TEXT NOT NULL,
        zone_label TEXT NOT NULL,
        color TEXT NOT NULL,
        points TEXT NOT NULL,
        tags TEXT NOT NULL,
        triggered_at INTEGER NOT NULL,
        snapshot_bytes INTEGER
      ) STRICT;
      CREATE INDEX events_of_stream ON events (stream_id);
      CREATE INDEX events_of_zone ON events (zone_id);
      CREATE INDEX events_by_time ON events (triggered_at);
    `,
  },
];
