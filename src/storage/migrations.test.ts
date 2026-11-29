// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import sqlite3InitModule, { type Database as SqliteDb } from '@sqlite.org/sqlite-wasm';
import { LATEST_SCHEMA_VERSION, migrate, migrations, type Migration } from './migrations';
import { StorageError } from './types';

const sqlite3 = await sqlite3InitModule();
let db: SqliteDb;
beforeEach(() => {
  db = new sqlite3.oo1.DB(':memory:');
});

const version = () => Number(db.selectValue('PRAGMA user_version'));
const tables = () =>
  db.exec({ sql: "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name", rowMode: 'array', returnValue: 'resultRows' }).flat();

const m = (version: number, sql: string): Migration => ({ version, name: `m${version}`, sql });

describe('migrate', () => {
  it('bringt eine leere DB auf die neueste Schema-Version', () => {
    expect(migrate(db)).toBe(LATEST_SCHEMA_VERSION);
    expect(version()).toBe(LATEST_SCHEMA_VERSION);
    expect(tables()).toContain('media');
  });

  it('ist idempotent', () => {
    migrate(db);
    expect(() => migrate(db)).not.toThrow();
    expect(version()).toBe(LATEST_SCHEMA_VERSION);
  });

  it('führt nur fehlende Migrationen aus', () => {
    migrate(db, [m(1, 'CREATE TABLE a (x)')]);
    migrate(db, [m(1, 'CREATE TABLE a (x)'), m(2, 'CREATE TABLE b (y)')]);
    expect(version()).toBe(2);
    expect(tables()).toEqual(['a', 'b']);
  });

  it('rollt eine fehlschlagende Migration komplett zurück', () => {
    migrate(db, [m(1, 'CREATE TABLE a (x)')]);
    expect(() => migrate(db, [m(1, 'CREATE TABLE a (x)'), m(2, 'CREATE TABLE b (y); KAPUTT')])).toThrow();
    expect(version()).toBe(1);
    expect(tables()).toEqual(['a']);
  });

  it('verweigert Daten aus einer neueren App-Version', () => {
    db.exec('PRAGMA user_version = 99');
    expect(() => migrate(db)).toThrow(StorageError);
    try {
      migrate(db);
    } catch (e) {
      expect((e as StorageError).code).toBe('newer-schema');
    }
  });

  it('erkennt Lücken in der Versionsfolge', () => {
    expect(() => migrate(db, [m(1, 'SELECT 1'), m(3, 'SELECT 1')])).toThrow(/erwartet 2/);
  });

  it('hat fortlaufende Versionen ab 1', () => {
    expect(migrations.map((x) => x.version)).toEqual(migrations.map((_, i) => i + 1));
  });
});
