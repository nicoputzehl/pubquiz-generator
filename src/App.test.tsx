import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeStorage } from './test/fakeStorage';
import { setHash } from './test/renderApp';

vi.mock('./pwa/useAppUpdate', () => ({
  useAppUpdate: () => ({ updateAvailable: true, applyUpdate: vi.fn(), dismiss: vi.fn() }),
}));

const { App } = await import('./App');

beforeEach(() => setHash('#/'));

describe('App', () => {
  it('zeigt Titel und leere Quizliste, sobald der Speicher bereit ist', async () => {
    render(<App openStorage={async () => fakeStorage()} />);
    expect(await screen.findByRole('heading', { name: 'Pubquiz Generator' })).toBeInTheDocument();
    expect(await screen.findByText('Noch keine Quiz vorhanden.')).toBeInTheDocument();
  });

  it('wechselt über die Navigation zu den Einstellungen', async () => {
    render(<App openStorage={async () => fakeStorage()} />);
    await userEvent.click(await screen.findByRole('link', { name: 'Einstellungen' }));
    expect(await screen.findByRole('heading', { name: 'Einstellungen' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Einstellungen' })).toHaveAttribute('aria-current', 'page');
  });

  it('zeigt außerhalb der Präsentation den Update-Hinweis', async () => {
    render(<App openStorage={async () => fakeStorage()} />);
    expect(await screen.findByText('Neue Version verfügbar.')).toBeInTheDocument();
  });
});
