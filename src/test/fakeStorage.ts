import { vi } from 'vitest';
import { LATEST_SCHEMA_VERSION } from '../storage/migrations';
import { createMemoryMediaStore } from '../storage/mediaStore';
import { createMemoryDatabase } from '../storage/memoryDatabase';
import { createStorage, type Storage } from '../storage/StorageProvider';

/** Minimaler Speicher für UI-Tests ohne Datenbank. */
export function fakeStorage(overrides: { mediaTotals?: { count: number; bytes: number } } = {}): Storage {
  return {
    info: { sqliteVersion: '3.54.1', schemaVersion: LATEST_SCHEMA_VERSION },
    db: { query: vi.fn(async () => []), run: vi.fn(async () => {}), batch: vi.fn(async () => {}) },
    media: {
      totals: vi.fn(async () => overrides.mediaTotals ?? { count: 0, bytes: 0 }),
    } as unknown as Storage['media'],
    quizzes: {
      list: vi.fn(async () => []),
    } as unknown as Storage['quizzes'],
  };
}

/** Echter Speicher auf In-Memory-SQLite – für UI-Tests mit realer Logik. */
export async function memoryStorage(): Promise<Storage> {
  const db = await createMemoryDatabase();
  return createStorage(db, { sqliteVersion: 'memory', schemaVersion: LATEST_SCHEMA_VERSION }, createMemoryMediaStore());
}
