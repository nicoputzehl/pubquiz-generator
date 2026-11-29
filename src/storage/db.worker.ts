/// <reference lib="webworker" />
// SQLite-WASM im Worker mit VFS "opfs-sahpool" (kein COOP/COEP nötig, siehe SPEC §2).
import sqlite3InitModule, { type Database as SqliteDb } from '@sqlite.org/sqlite-wasm';
import { migrate } from './migrations';
import { executeRequest, type DbReadyMessage, type DbRequestMessage, type DbResponseMessage } from './protocol';
import { classifyStorageError } from './classifyStorageError';

declare const self: DedicatedWorkerGlobalScope;

const DB_FILE = '/pubquiz.sqlite3';
const POOL_NAME = 'pubquiz';

const dbPromise: Promise<SqliteDb> = (async () => {
  const sqlite3 = await sqlite3InitModule();
  const pool = await sqlite3.installOpfsSAHPoolVfs({ name: POOL_NAME });
  const db = new pool.OpfsSAHPoolDb(DB_FILE);
  const schemaVersion = migrate(db);
  const ready: DbReadyMessage = { kind: 'ready', info: { sqliteVersion: sqlite3.version.libVersion, schemaVersion } };
  self.postMessage(ready);
  return db;
})();

dbPromise.catch((e) => {
  const msg: DbReadyMessage = { kind: 'init-error', code: classifyStorageError(e), message: String((e as Error)?.message ?? e) };
  self.postMessage(msg);
});

self.onmessage = async (ev: MessageEvent<DbRequestMessage>) => {
  const { id, request } = ev.data;
  let response: DbResponseMessage;
  try {
    const db = await dbPromise;
    response = { id, ok: true, rows: executeRequest(db, request) };
  } catch (e) {
    response = { id, ok: false, error: String((e as Error)?.message ?? e) };
  }
  self.postMessage(response);
};
