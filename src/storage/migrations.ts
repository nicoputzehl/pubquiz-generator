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
  {
    version: 2,
    name: 'quiz-round-question',
    // Fragetyp ohne CHECK-Constraint: SQLite kann CHECKs nicht nachträglich ändern,
    // neue Typen (MC, Bild, …) kommen in späteren Etappen. Validierung übernimmt die App.
    sql: `
      CREATE TABLE quiz (
        id         TEXT PRIMARY KEY,
        title      TEXT NOT NULL DEFAULT '',
        intro      TEXT NOT NULL DEFAULT '',   -- Markdown, leer = kein Erklärungs-Screen
        outro      TEXT,                       -- Markdown, NULL = Standard-Abschlusstext
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE round (
        id       TEXT PRIMARY KEY,
        quiz_id  TEXT NOT NULL REFERENCES quiz(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        title    TEXT NOT NULL DEFAULT '',
        intro    TEXT NOT NULL DEFAULT ''      -- Markdown, leer = kein Erklärungs-Screen
      );
      CREATE INDEX round_by_quiz ON round (quiz_id, position);

      CREATE TABLE question (
        id       TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES round(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        type     TEXT NOT NULL,                -- 'open' (weitere Typen folgen)
        text     TEXT NOT NULL DEFAULT '',
        answer   TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX question_by_round ON question (round_id, position);
    `,
  },
  {
    version: 3,
    name: 'question-option',
    // Antwortoptionen für Multiple Choice. „Genau eine richtig“ und „2–6 Optionen“
    // setzt das Repository durch (SPEC §4).
    sql: `
      CREATE TABLE question_option (
        id          TEXT PRIMARY KEY,
        question_id TEXT NOT NULL REFERENCES question(id) ON DELETE CASCADE,
        position    INTEGER NOT NULL,
        text        TEXT NOT NULL DEFAULT '',
        is_correct  INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX option_by_question ON question_option (question_id, position);
    `,
  },
  {
    version: 4,
    name: 'question-image',
    // Bilder einer Bildfrage (1–6, SPEC §4), je mit eigener Antwort.
    // media_id ohne Kaskade: ein Medium kann nicht gelöscht werden, solange es benutzt wird.
    // Verwaiste Medien räumt MediaRepository.removeUnreferenced() auf.
    sql: `
      CREATE TABLE question_image (
        id          TEXT PRIMARY KEY,
        question_id TEXT NOT NULL REFERENCES question(id) ON DELETE CASCADE,
        position    INTEGER NOT NULL,
        media_id    TEXT NOT NULL REFERENCES media(id),
        answer      TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX image_by_question ON question_image (question_id, position);
      CREATE INDEX image_by_media ON question_image (media_id);
    `,
  },
  {
    version: 5,
    name: 'question-media',
    // Ein Medium pro Video-/Soundfrage (SPEC §4). NULL bei allen anderen Fragetypen.
    sql: `
      ALTER TABLE question ADD COLUMN media_id TEXT REFERENCES media(id);
      CREATE INDEX question_by_media ON question (media_id);
    `,
  },
];

/**
 * Alle Stellen, die auf Medien verweisen. Neue Medien-Verweise hier ergänzen,
 * sonst räumt removeUnreferenced() sie weg.
 * Achtung: NULL-Werte ausschließen – `x NOT IN (…, NULL)` ist in SQL nie wahr.
 */
export const MEDIA_REFERENCES_SQL = `
  SELECT media_id FROM question_image
  UNION
  SELECT media_id FROM question WHERE media_id IS NOT NULL`;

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
