import { vi } from 'vitest';
import type { Storage } from '../storage/StorageProvider';

/** Minimaler Speicher für UI-Tests in jsdom (ohne SQLite/OPFS). */
export function fakeStorage(overrides: { mediaTotals?: { count: number; bytes: number } } = {}): Storage {
  return {
    info: { sqliteVersion: '3.54.1', schemaVersion: 1 },
    db: { query: vi.fn(async () => []), run: vi.fn(async () => {}), batch: vi.fn(async () => {}) },
    media: {
      totals: vi.fn(async () => overrides.mediaTotals ?? { count: 0, bytes: 0 }),
    } as unknown as Storage['media'],
  };
}
