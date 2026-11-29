// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createMemoryDatabase } from './memoryDatabase';

const schema = [{ version: 1, name: 't', sql: 'CREATE TABLE t (id TEXT PRIMARY KEY, n INTEGER)' }];

describe('Database (In-Memory, gleiche Logik wie der Worker)', () => {
  it('schreibt und liest Zeilen als Objekte', async () => {
    const db = await createMemoryDatabase(schema);
    await db.run('INSERT INTO t VALUES (?, ?)', ['a', 1]);
    expect(await db.query('SELECT * FROM t')).toEqual([{ id: 'a', n: 1 }]);
  });

  it('batch ist atomar: ein Fehler verwirft alle Anweisungen', async () => {
    const db = await createMemoryDatabase(schema);
    await expect(
      db.batch([
        { sql: 'INSERT INTO t VALUES (?, ?)', bind: ['a', 1] },
        { sql: 'INSERT INTO t VALUES (?, ?)', bind: ['a', 2] }, // doppelter Primärschlüssel
      ]),
    ).rejects.toThrow();
    expect(await db.query('SELECT * FROM t')).toEqual([]);
  });

  it('batch schreibt alles bei Erfolg', async () => {
    const db = await createMemoryDatabase(schema);
    await db.batch([
      { sql: 'INSERT INTO t VALUES (?, ?)', bind: ['a', 1] },
      { sql: 'INSERT INTO t VALUES (?, ?)', bind: ['b', 2] },
    ]);
    expect(await db.query('SELECT id FROM t ORDER BY id')).toEqual([{ id: 'a' }, { id: 'b' }]);
  });
});
