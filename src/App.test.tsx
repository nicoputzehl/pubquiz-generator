import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('./pwa/useAppUpdate', () => ({
  useAppUpdate: () => ({ updateAvailable: false, applyUpdate: vi.fn(), dismiss: vi.fn() }),
}));

const { App } = await import('./App');

describe('App', () => {
  it('zeigt Titel und leeren Startzustand', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Pubquiz Generator' })).toBeInTheDocument();
    expect(screen.getByText('Noch keine Quiz vorhanden.')).toBeInTheDocument();
  });
});
