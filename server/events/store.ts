import type { Database } from "bun:sqlite";

import type { EventFilter, EventFilterOptions, ZoneEvent } from "../../shared/events";
import type { Point } from "../../shared/zones";

const KEPT_DAYS = "event_days";

type Row = Omit<ZoneEvent, "points" | "tags" | "hasSnapshot"> & {
  points: string;
  tags: string;
  hasSnapshot: number;
};

export type EventQuery = EventFilter & { before?: number; limit: number };

const COLUMNS = `
  id, stream_id AS streamId, zone_id AS zoneId, stream_name AS streamName,
  zone_label AS zoneLabel, color, points, tags, triggered_at AS time,
  snapshot_bytes IS NOT NULL AS hasSnapshot`;

export function insertEvent(
  database: Database,
  event: Omit<ZoneEvent, "id" | "hasSnapshot">,
): number {
  return Number(
    database
      .query(
        `INSERT INTO events
           (stream_id, zone_id, stream_name, zone_label, color, points, tags, triggered_at)
         VALUES ($streamId, $zoneId, $streamName, $zoneLabel, $color, $points, $tags, $time)`,
      )
      .run({
        ...event,
        points: JSON.stringify(event.points),
        tags: JSON.stringify(event.tags),
      }).lastInsertRowid,
  );
}

export function saveSnapshotSize(database: Database, id: number, bytes: number): boolean {
  return (
    database.query("UPDATE events SET snapshot_bytes = ? WHERE id = ?").run(bytes, id).changes > 0
  );
}

export function listEvents(
  database: Database,
  { stream, zone, tag, before, limit }: EventQuery,
): ZoneEvent[] {
  return database
    .query<Row, Record<string, number | string | null>>(
      `SELECT ${COLUMNS} FROM events
       WHERE ($before IS NULL OR id < $before)
         AND ($stream IS NULL OR stream_id = $stream)
         AND ($zone IS NULL OR zone_id = $zone)
         AND ($tag IS NULL OR EXISTS
           (SELECT 1 FROM json_each(events.tags) WHERE value = $tag COLLATE NOCASE))
       ORDER BY id DESC LIMIT $limit`,
    )
    .all({
      stream: stream ?? null,
      zone: zone ?? null,
      tag: tag ?? null,
      before: before ?? null,
      limit,
    })
    .map((row) => ({
      ...row,
      points: JSON.parse(row.points) as Point[],
      tags: JSON.parse(row.tags) as string[],
      hasSnapshot: row.hasSnapshot === 1,
    }));
}

export function listFilterOptions(database: Database): EventFilterOptions {
  const streams = database
    .query<{ id: number; name: string }, []>(
      `SELECT stream_id AS id, stream_name AS name, max(id) FROM events
       GROUP BY stream_id ORDER BY stream_name COLLATE NOCASE`,
    )
    .all();
  const zones = database
    .query<{ id: number; label: string; streamId: number }, []>(
      `SELECT zone_id AS id, zone_label AS label, stream_id AS streamId, max(id) FROM events
       GROUP BY zone_id ORDER BY zone_label COLLATE NOCASE`,
    )
    .all();
  const tags = database
    .query<{ tag: string }, []>(
      `SELECT value AS tag FROM events, json_each(events.tags)
       GROUP BY value COLLATE NOCASE ORDER BY value COLLATE NOCASE`,
    )
    .all();
  return {
    streams: streams.map(({ id, name }) => ({ id, name })),
    zones: zones.map(({ id, label, streamId }) => ({ id, label, streamId })),
    tags: tags.map(({ tag }) => tag),
  };
}

export function measureEvents(database: Database): { events: number; bytes: number } {
  return database
    .query<{ events: number; bytes: number }, []>(
      "SELECT count(*) AS events, coalesce(sum(snapshot_bytes), 0) AS bytes FROM events",
    )
    .get() as { events: number; bytes: number };
}

export function countEventsBefore(database: Database, time: number): number {
  return (
    database
      .query<{ count: number }, [number]>(
        "SELECT count(*) AS count FROM events WHERE triggered_at < ?",
      )
      .get(time)?.count ?? 0
  );
}

export function deleteOldEvents(
  database: Database,
  { before, most }: { before: number; most: number },
): number[] {
  return database
    .query<{ id: number }, [number, number]>(
      `DELETE FROM events
       WHERE triggered_at < ?1
         OR id <= (SELECT id FROM events ORDER BY id DESC LIMIT 1 OFFSET ?2)
       RETURNING id`,
    )
    .all(before, most)
    .map((row) => row.id);
}

export function listEventIds(database: Database): Set<number> {
  return new Set(
    database
      .query<{ id: number }, []>("SELECT id FROM events")
      .all()
      .map((row) => row.id),
  );
}

export function findKeptDays(database: Database): string | undefined {
  return database
    .query<{ value: string }, [string]>("SELECT value FROM settings WHERE key = ?")
    .get(KEPT_DAYS)?.value;
}

export function saveKeptDays(database: Database, days: string) {
  database.query("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(KEPT_DAYS, days);
}
