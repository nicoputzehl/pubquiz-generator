/** Werte, die zwischen App und Datenbank-Worker ausgetauscht werden. */
export type SqlValue = string | number | null | Uint8Array;
export type Row = Record<string, SqlValue>;

export type Statement = { sql: string; bind?: SqlValue[] };

/**
 * Asynchrone Datenbank-Schnittstelle der App.
 * Im Browser liegt dahinter ein Worker (SQLite-WASM + OPFS), in Tests eine In-Memory-DB.
 */
export interface Database {
  /** Liest Zeilen als Objekte. */
  query<T extends Row = Row>(sql: string, bind?: SqlValue[]): Promise<T[]>;
  /** Führt eine schreibende Anweisung aus. */
  run(sql: string, bind?: SqlValue[]): Promise<void>;
  /** Führt alle Anweisungen in einer Transaktion aus – alle oder keine. */
  batch(statements: Statement[]): Promise<void>;
}

/** Infos, die der Worker nach erfolgreichem Start liefert. */
export type DbInfo = {
  sqliteVersion: string;
  schemaVersion: number;
};

/** Warum der Speicher nicht starten konnte – steuert die Fehlermeldung in der UI. */
export type StorageErrorCode =
  /** OPFS ist bereits von einem anderen Fenster/Tab dieser App belegt. */
  | 'locked'
  /** Browser unterstützt OPFS / Worker nicht (z. B. privates Fenster). */
  | 'unsupported'
  /** Gespeicherte Daten stammen aus einer neueren App-Version. */
  | 'newer-schema'
  | 'unknown';

export class StorageError extends Error {
  constructor(
    readonly code: StorageErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}
