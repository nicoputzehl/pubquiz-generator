import { StorageError, type StorageErrorCode } from './types';

/** Ordnet Fehler beim Speicherstart einer verständlichen Ursache zu (steuert die UI-Meldung). */
export function classifyStorageError(e: unknown): StorageErrorCode {
  if (e instanceof StorageError) return e.code;
  const msg = String((e as Error)?.message ?? e);
  const name = String((e as Error)?.name ?? '');

  // Zweites Fenster: SAHPool bekommt die exklusiven Datei-Handles nicht.
  // Chromium: NoModificationAllowedError · WebKit: InvalidStateError ("object is in an invalid state")
  if (
    name === 'NoModificationAllowedError' ||
    name === 'InvalidStateError' ||
    /NoModificationAllowed|Access Handles cannot be created|locked|object is in an invalid state/i.test(msg)
  ) {
    return 'locked';
  }
  // Safari im privaten Fenster bzw. flüchtigem Profil: Sync-Handles schlagen "transient" fehl.
  if (/unknown transient reason/i.test(msg)) return 'unsupported';
  if (/getDirectory|SecurityError|not supported|OPFS/i.test(msg)) return 'unsupported';
  return 'unknown';
}
