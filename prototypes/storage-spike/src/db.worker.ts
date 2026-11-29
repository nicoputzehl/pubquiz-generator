// PROTOTYPE – SQLite-WASM im Worker mit OPFS-SAHPool-VFS (braucht kein COOP/COEP)
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';

type Req = { id: number; sql: string; bind?: unknown[] };

const ready = (async () => {
  const t0 = performance.now();
  const sqlite3 = await sqlite3InitModule();
  const pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'prototype-pool' });
  const db = new pool.OpfsSAHPoolDb('/PROTOTYPE-wipe-me.sqlite3');
  db.exec(`CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    path TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  postMessage({
    id: 0,
    info: {
      sqliteVersion: sqlite3.version.libVersion,
      vfs: 'opfs-sahpool',
      initMs: Math.round(performance.now() - t0),
    },
  });
  return db;
})().catch((e) => {
  postMessage({ id: 0, error: String(e) });
  throw e;
});

self.onmessage = async (ev: MessageEvent<Req>) => {
  const { id, sql, bind } = ev.data;
  try {
    const db = await ready;
    const rows = db.exec({ sql, bind: bind as never, rowMode: 'object', returnValue: 'resultRows' });
    postMessage({ id, rows });
  } catch (e) {
    postMessage({ id, error: String(e) });
  }
};
