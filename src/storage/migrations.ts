import type { Database as SqliteDb } from '@sqlite.org/sqlite-wasm';
import { StorageError } from './types';

export type Migration = {
  /** Fortlaufend ab 1, ohne Lücken. */
  version: number;
  name: string;
  sql: string;
};

/**
 * Schema-Historie. Bestehende Einträge nie ändern – nur neue anhängen.
 * Die Version steht in `PRAGMA user_version` und wandert mit in Exporte (SPEC §2).
 */
export const migrations: Migration[] = [
  {
    version: 1,
    name: 'media',
    sql: `
      CREATE TABLE media (
        id            TEXT PRIMARY KEY,           -- UUID
        path          TEXT NOT NULL UNIQUE,       -- relativ zum OPFS-Root, z. B. "media/<uuid>"
        mime          TEXT NOT NULL,
        size          INTEGER NOT NULL,
        original_name TEXT NOT NULL,
        created_at    TEXT NOT NULL               -- ISO-8601
      );
    `,
  },
];

export const LATEST_SCHEMA_VERSION = migrations[migrations.length - 1].version;

/**
 * Bringt die Datenbank auf den neuesten Stand. Jede Migration läuft in einer eigenen
 * Transaktion zusammen mit dem Hochsetzen der Version – bricht sie ab, bleibt alles beim Alten.
 */
export function migrate(db: SqliteDb, list: Migration[] = migrations): number {
  list.forEach((m, i) => {
    if (m.version !== i + 1) throw new Error(`Migration ${m.name}: Version ${m.version}, erwartet ${i + 1}`);
  });

  const latest = list.length;
  const current = Number(db.selectValue('PRAGMA user_version'));

  if (current > latest) {
    throw new StorageError(
      'newer-schema',
      `Die gespeicherten Daten (Schema ${current}) stammen aus einer neueren App-Version (unterstützt: ${latest}).`,
    );
  }

  db.exec('PRAGMA foreign_keys = ON');
  for (const m of list.slice(current)) {
    db.transaction((tx) => {
      tx.exec(m.sql);
      tx.exec(`PRAGMA user_version = ${m.version}`);
    });
  }
  return latest;
}
