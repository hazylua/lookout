import { Database } from "bun:sqlite";

export type Migration = { id: string; sql: string };

export function openDatabase(path: string): Database {
  const database = new Database(path, { create: true, strict: true });
  database.run("PRAGMA journal_mode = WAL");
  database.run("PRAGMA foreign_keys = ON");
  database.run("PRAGMA busy_timeout = 5000");
  return database;
}

export function migrate(database: Database, migrations: readonly Migration[]): string[] {
  database.run(
    "CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL) STRICT",
  );
  const applied = new Set(
    database
      .query<{ id: string }, []>("SELECT id FROM migrations")
      .all()
      .map((row) => row.id),
  );
  const pending = migrations.filter((migration) => !applied.has(migration.id));
  const record = database.query("INSERT INTO migrations (id, applied_at) VALUES (?, ?)");
  database
    .transaction(() => {
      for (const migration of pending) {
        database.run(migration.sql);
        record.run(migration.id, Date.now());
      }
    })
    .immediate();
  return pending.map((migration) => migration.id);
}

export function answersQueries(database: Database): boolean {
  try {
    database.query("SELECT count(*) FROM migrations").get();
    return true;
  } catch {
    return false;
  }
}
