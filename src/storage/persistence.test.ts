import { describe, expect, it, vi } from 'vitest';
import { getPersistenceStatus, requestPersistence } from './persistence';

const sm = (persisted: boolean, persistResult = true) => ({
  persisted: vi.fn(async () => persisted),
  persist: vi.fn(async () => persistResult),
  estimate: vi.fn(async () => ({ usage: 100, quota: 1000 })),
});

describe('Persistenz', () => {
  it('liest Status und Quota', async () => {
    expect(await getPersistenceStatus(sm(true))).toEqual({ persisted: true, usageBytes: 100, quotaBytes: 1000 });
  });

  it('fragt nicht erneut, wenn bereits dauerhaft', async () => {
    const s = sm(true);
    expect(await requestPersistence(s)).toBe(true);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('fordert dauerhaftes Speichern an und gibt das Ergebnis weiter', async () => {
    const s = sm(false, false);
    expect(await requestPersistence(s)).toBe(false);
    expect(s.persist).toHaveBeenCalledOnce();
  });

  it('meldet „unbekannt“, wenn die API fehlt', async () => {
    expect(await getPersistenceStatus(undefined)).toEqual({ persisted: null, usageBytes: null, quotaBytes: null });
    expect(await requestPersistence(undefined)).toBeNull();
  });
});
