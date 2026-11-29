import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeStorage } from './test/fakeStorage';

vi.mock('./pwa/useAppUpdate', () => ({
  useAppUpdate: () => ({ updateAvailable: false, applyUpdate: vi.fn(), dismiss: vi.fn() }),
}));

const { App } = await import('./App');

describe('App', () => {
  it('zeigt Titel und leeren Startzustand, sobald der Speicher bereit ist', async () => {
    render(<App openStorage={async () => fakeStorage()} />);
    expect(screen.getByRole('heading', { name: 'Pubquiz Generator' })).toBeInTheDocument();
    expect(await screen.findByText('Noch keine Quiz vorhanden.')).toBeInTheDocument();
  });

  it('wechselt zu den Einstellungen', async () => {
    render(<App openStorage={async () => fakeStorage()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Einstellungen' }));
    expect(await screen.findByRole('heading', { name: 'Einstellungen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Einstellungen' })).toHaveAttribute('aria-current', 'page');
  });
});
