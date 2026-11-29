import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { StorageProvider, type Storage } from '../storage/StorageProvider';
import { memoryStorage } from './fakeStorage';

/** Rendert UI mit echtem In-Memory-Speicher. */
export async function renderWithStorage(ui: ReactNode, storage?: Storage) {
  const s = storage ?? (await memoryStorage());
  const result = render(<StorageProvider open={async () => s}>{ui}</StorageProvider>);
  return { ...result, storage: s };
}

export function setHash(hash: string) {
  history.replaceState(null, '', hash || '#/');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
