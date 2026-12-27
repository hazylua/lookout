import type { Database } from "bun:sqlite";

import type { SoundFormat } from "./rules";

export type StoredSound = { id: number; name: string; file: string; format: SoundFormat };

const COLUMNS = "id, name, file, format";

export function listSounds(database: Database): StoredSound[] {
  return database
    .query<StoredSound, []>(`SELECT ${COLUMNS} FROM sounds ORDER BY name COLLATE NOCASE, id`)
    .all();
}

export function findSound(database: Database, id: number): StoredSound | undefined {
  return (
    database.query<StoredSound, [number]>(`SELECT ${COLUMNS} FROM sounds WHERE id = ?`).get(id) ??
    undefined
  );
}

export function insertSound(database: Database, sound: Omit<StoredSound, "id">): number {
  return Number(
    database
      .query(
        `INSERT INTO sounds (name, file, format, created_at)
         VALUES ($name, $file, $format, unixepoch() * 1000)`,
      )
      .run(sound).lastInsertRowid,
  );
}

export function renameSound(database: Database, id: number, name: string) {
  database.query("UPDATE sounds SET name = ? WHERE id = ?").run(name, id);
}

export function deleteSound(database: Database, id: number) {
  database.query("DELETE FROM sounds WHERE id = ?").run(id);
}
