import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsPage } from './SettingsPage';
import { StorageProvider } from '../storage/StorageProvider';
import { fakeStorage } from '../test/fakeStorage';
import type { PersistenceStatus } from '../storage/persistence';
import { LATEST_SCHEMA_VERSION } from '../storage/migrations';

function renderPage(status: PersistenceStatus, request = vi.fn(async () => true)) {
  let current = status;
  const persistence = {
    get: vi.fn(async () => current),
    request: vi.fn(async () => {
      const r = await request();
      current = { ...current, persisted: r };
      return r;
    }),
  };
  render(
    <StorageProvider open={async () => fakeStorage({ mediaTotals: { count: 2, bytes: 1536 } })}>
      <SettingsPage persistence={persistence} />
    </StorageProvider>,
  );
  return persistence;
}

describe('SettingsPage', () => {
  it('zeigt dauerhaftes Speichern, Belegung, Medien und Schema-Version', async () => {
    renderPage({ persisted: true, usageBytes: 2048, quotaBytes: 1024 ** 3 });
    expect(await screen.findByText('2,0 KB von 1,0 GB belegt')).toBeInTheDocument();
    expect(screen.getByTestId('persist-status')).toHaveTextContent('Daten werden dauerhaft gespeichert.');
    expect(screen.getByTestId('media-totals')).toHaveTextContent('2 Mediendateien (1,5 KB)');
    expect(screen.getByTestId('db-info')).toHaveTextContent(`SQLite 3.54.1 · Schema-Version ${LATEST_SCHEMA_VERSION}`);
  });

  it('bietet bei nicht dauerhaftem Speicher eine erneute Anfrage an', async () => {
    const p = renderPage({ persisted: false, usageBytes: 0, quotaBytes: 0 });
    const button = await screen.findByRole('button', { name: 'Dauerhaftes Speichern anfordern' });
    expect(screen.getByTestId('persist-status')).toHaveTextContent('darf die Daten bei Speichermangel löschen');
    expect(await screen.findByTestId('media-totals')).toBeInTheDocument();

    await userEvent.click(button);
    expect(p.request).toHaveBeenCalledOnce();
    expect(await screen.findByText(/Daten werden dauerhaft gespeichert/)).toBeInTheDocument();
  });
});
