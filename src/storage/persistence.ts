export type PersistenceStatus = {
  /** `true` = Browser räumt die Daten nicht von selbst weg. `null` = API fehlt. */
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
};

type StorageManagerLike = Pick<StorageManager, 'persisted' | 'persist' | 'estimate'>;

const manager = (): StorageManagerLike | undefined =>
  typeof navigator !== 'undefined' ? navigator.storage : undefined;

export async function getPersistenceStatus(sm = manager()): Promise<PersistenceStatus> {
  if (!sm) return { persisted: null, usageBytes: null, quotaBytes: null };
  const [persisted, est] = await Promise.all([sm.persisted(), sm.estimate()]);
  return { persisted, usageBytes: est.usage ?? null, quotaBytes: est.quota ?? null };
}

/** Bittet den Browser, die Daten dauerhaft zu behalten (SPEC §2). */
export async function requestPersistence(sm = manager()): Promise<boolean | null> {
  if (!sm) return null;
  if (await sm.persisted()) return true;
  return sm.persist();
}
