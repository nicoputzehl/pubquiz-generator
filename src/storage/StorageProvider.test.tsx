import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StorageProvider, useStorage } from './StorageProvider';
import { StorageError } from './types';
import { fakeStorage } from '../test/fakeStorage';
import { LATEST_SCHEMA_VERSION } from './migrations';

function Probe() {
  const { info } = useStorage();
  return <p>Schema {info.schemaVersion}</p>;
}

describe('StorageProvider', () => {
  it('zeigt einen Ladezustand und dann die Kinder', async () => {
    render(
      <StorageProvider open={async () => fakeStorage()}>
        <Probe />
      </StorageProvider>,
    );
    expect(screen.getByText('Speicher wird geöffnet …')).toBeInTheDocument();
    expect(await screen.findByText(`Schema ${LATEST_SCHEMA_VERSION}`)).toBeInTheDocument();
  });

  it('erklärt, wenn die App schon in einem anderen Fenster offen ist', async () => {
    render(
      <StorageProvider open={() => Promise.reject(new StorageError('locked', 'NoModificationAllowedError'))}>
        <Probe />
      </StorageProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('bereits in einem anderen Fenster');
    expect(screen.queryByText(/Schema/)).not.toBeInTheDocument();
  });

  it('erklärt nicht unterstützte Browser', async () => {
    render(
      <StorageProvider open={() => Promise.reject(new StorageError('unsupported', 'kein OPFS'))}>
        <Probe />
      </StorageProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('unterstützt die lokale Speicherung nicht');
  });

  it('fängt unbekannte Fehler ab', async () => {
    render(
      <StorageProvider open={() => Promise.reject(new Error('boom'))}>
        <Probe />
      </StorageProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('unerwarteter Fehler');
    expect(screen.getByText('boom')).toBeInTheDocument();
  });
});
