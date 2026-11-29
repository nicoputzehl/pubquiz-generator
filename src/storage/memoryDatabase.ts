import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { migrate, type Migration } from './migrations';
import { executeRequest } from './protocol';
import type { Database } from './types';

/**
 * In-Memory-Datenbank mit identischer Schnittstelle wie der Worker – für Tests.
 * Nutzt dieselbe Migrations- und Ausführungslogik, nur ohne OPFS und Worker.
 */
export async function createMemoryDatabase(list?: Migration[]): Promise<Database & { close(): void }> {
  const sqlite3 = await sqlite3InitModule();
  const db = new sqlite3.oo1.DB(':memory:');
  migrate(db, list);
  const exec = async (r: Parameters<typeof executeRequest>[1]) => executeRequest(db, r);
  return {
    query: async (sql, bind) => (await exec({ kind: 'query', sql, bind })) as never,
    run: async (sql, bind) => void (await exec({ kind: 'run', sql, bind })),
    batch: async (statements) => void (await exec({ kind: 'batch', statements })),
    close: () => db.close(),
  };
}
