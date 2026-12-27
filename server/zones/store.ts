import type { Database } from "bun:sqlite";

import type { Point, Zone, ZoneFields } from "../../shared/zones";

type Row = Omit<Zone, "points" | "enabled" | "tags"> & {
  points: string;
  enabled: number;
  tags: string;
};

const SELECT = `
  SELECT id, stream_id AS streamId, label, points, color, sensitivity, cooldown, enabled,
    sound_id AS soundId,
    (SELECT json_group_array(name) FROM
      (SELECT tags.name FROM zone_tags JOIN tags ON tags.id = tag_id
       WHERE zone_id = zones.id ORDER BY zone_tags.position)) AS tags
  FROM zones`;

function toZone(row: Row): Zone {
  return {
    ...row,
    points: JSON.parse(row.points) as Point[],
    enabled: row.enabled === 1,
    tags: JSON.parse(row.tags) as string[],
  };
}

export function listZones(database: Database, streamId?: number): Zone[] {
  return database
    .query<Row, [number | null]>(`${SELECT} WHERE ?1 IS NULL OR stream_id = ?1 ORDER BY id`)
    .all(streamId ?? null)
    .map(toZone);
}

export function findZone(database: Database, id: number): Zone | undefined {
  const row = database.query<Row, [number]>(`${SELECT} WHERE id = ?`).get(id);
  return row === null ? undefined : toZone(row);
}

export function countZones(database: Database, streamId: number): number {
  return (
    database
      .query<{ count: number }, [number]>("SELECT count(*) AS count FROM zones WHERE stream_id = ?")
      .get(streamId)?.count ?? 0
  );
}

export function insertZone(database: Database, streamId: number, fields: ZoneFields): number {
  return database.transaction(() => {
    const { lastInsertRowid } = database
      .query(
        `INSERT INTO zones
           (stream_id, label, points, color, sensitivity, cooldown, enabled, sound_id)
         VALUES
           ($streamId, $label, $points, $color, $sensitivity, $cooldown, $enabled, $soundId)`,
      )
      .run({ streamId, ...toRow(fields) });
    const id = Number(lastInsertRowid);
    replaceTags(database, id, fields.tags);
    return id;
  })();
}

export function updateZone(database: Database, id: number, fields: ZoneFields) {
  database.transaction(() => {
    database
      .query(
        `UPDATE zones SET label = $label, points = $points, color = $color,
           sensitivity = $sensitivity, cooldown = $cooldown, enabled = $enabled,
           sound_id = $soundId
         WHERE id = $id`,
      )
      .run({ id, ...toRow(fields) });
    replaceTags(database, id, fields.tags);
  })();
}

export function deleteZone(database: Database, id: number) {
  database.transaction(() => {
    database.query("DELETE FROM zones WHERE id = ?").run(id);
    deleteUnusedTags(database);
  })();
}

export function replaceSound(database: Database, soundId: number, replacement: number | null) {
  database.query("UPDATE zones SET sound_id = ? WHERE sound_id = ?").run(replacement, soundId);
}

export function listTags(database: Database): string[] {
  return database
    .query<{ name: string }, []>(
      "SELECT name FROM tags WHERE id IN (SELECT tag_id FROM zone_tags) ORDER BY name",
    )
    .all()
    .map((tag) => tag.name);
}

function toRow({ label, points, color, sensitivity, cooldown, enabled, soundId }: ZoneFields) {
  return {
    soundId,
    label,
    color,
    sensitivity,
    cooldown,
    points: JSON.stringify(points),
    enabled: enabled ? 1 : 0,
  };
}

function replaceTags(database: Database, zoneId: number, tags: readonly string[]) {
  database.query("DELETE FROM zone_tags WHERE zone_id = ?").run(zoneId);
  deleteUnusedTags(database);
  const addTag = database.query("INSERT INTO tags (name) VALUES (?) ON CONFLICT DO NOTHING");
  const link = database.query(
    "INSERT INTO zone_tags (zone_id, tag_id, position) SELECT ?, id, ? FROM tags WHERE name = ?",
  );
  for (const [position, tag] of tags.entries()) {
    addTag.run(tag);
    link.run(zoneId, position, tag);
  }
}

function deleteUnusedTags(database: Database) {
  database.run("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM zone_tags)");
}
