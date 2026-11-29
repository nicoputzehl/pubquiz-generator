import type { DbReadyMessage, DbRequest, DbResponseMessage } from './protocol';
import { StorageError, type Database, type DbInfo, type Row } from './types';

/** Startet den DB-Worker. Löst erst auf, wenn Migrationen durch sind. */
export function startWorkerDatabase(): Promise<{ db: Database; info: DbInfo }> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      reject(new StorageError('unsupported', String(e)));
      return;
    }

    let nextId = 1;
    const pending = new Map<number, { resolve: (rows?: Row[]) => void; reject: (e: Error) => void }>();

    const send = (request: DbRequest) =>
      new Promise<Row[] | undefined>((res, rej) => {
        const id = nextId++;
        pending.set(id, { resolve: res, reject: rej });
        worker.postMessage({ id, request });
      });

    const db: Database = {
      query: async <T extends Row>(sql: string, bind?: Row[string][]) =>
        ((await send({ kind: 'query', sql, bind })) ?? []) as T[],
      run: async (sql, bind) => void (await send({ kind: 'run', sql, bind })),
      batch: async (statements) => void (await send({ kind: 'batch', statements })),
    };

    worker.onerror = (e) => reject(new StorageError('unsupported', e.message || 'Worker konnte nicht starten'));
    worker.onmessage = (ev: MessageEvent<DbReadyMessage | DbResponseMessage>) => {
      const m = ev.data;
      if ('kind' in m) {
        if (m.kind === 'ready') resolve({ db, info: m.info });
        else reject(new StorageError(m.code, m.message));
        return;
      }
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (!p) return;
      if (m.ok) p.resolve(m.rows);
      else p.reject(new Error(m.error));
    };
  });
}
