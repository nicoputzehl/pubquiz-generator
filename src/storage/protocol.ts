import type { Database as SqliteDb } from '@sqlite.org/sqlite-wasm';
import type { DbInfo, Row, SqlValue, Statement, StorageErrorCode } from './types';

/** Nachrichten App → Worker */
export type DbRequest =
  | { kind: 'query'; sql: string; bind?: SqlValue[] }
  | { kind: 'run'; sql: string; bind?: SqlValue[] }
  | { kind: 'batch'; statements: Statement[] };

export type DbRequestMessage = { id: number; request: DbRequest };

/** Nachrichten Worker → App */
export type DbResponseMessage =
  | { id: number; ok: true; rows?: Row[] }
  | { id: number; ok: false; error: string };

export type DbReadyMessage =
  | { kind: 'ready'; info: DbInfo }
  | { kind: 'init-error'; code: StorageErrorCode; message: string };

/**
 * Führt eine Anfrage synchron gegen eine geöffnete SQLite-DB aus.
 * Wird vom Worker und von der In-Memory-Test-DB gleichermaßen genutzt.
 */
export function executeRequest(db: SqliteDb, request: DbRequest): Row[] | undefined {
  switch (request.kind) {
    case 'query':
      return db.exec({
        sql: request.sql,
        bind: request.bind,
        rowMode: 'object',
        returnValue: 'resultRows',
      }) as Row[];
    case 'run':
      db.exec({ sql: request.sql, bind: request.bind });
      return undefined;
    case 'batch':
      db.transaction((tx) => {
        for (const s of request.statements) tx.exec({ sql: s.sql, bind: s.bind });
      });
      return undefined;
  }
}
