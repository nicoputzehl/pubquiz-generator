import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UpdatePrompt } from './UpdatePrompt';

function setup(overrides: Partial<Parameters<typeof UpdatePrompt>[0]> = {}) {
  const props = {
    updateAvailable: true,
    applyUpdate: vi.fn(),
    dismiss: vi.fn(),
    ...overrides,
  };
  render(<UpdatePrompt {...props} />);
  return props;
}

describe('UpdatePrompt', () => {
  it('zeigt nichts, solange keine neue Version wartet', () => {
    setup({ updateAvailable: false });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('bietet bei neuer Version „Neu laden“ an und aktiviert erst auf Klick', async () => {
    const props = setup();
    expect(screen.getByRole('status')).toHaveTextContent('Neue Version verfügbar.');
    expect(props.applyUpdate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(props.applyUpdate).toHaveBeenCalledOnce();
  });

  it('lässt sich auf später verschieben', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Später' }));
    expect(props.dismiss).toHaveBeenCalledOnce();
  });

  it('bleibt während einer Präsentation unsichtbar', () => {
    setup({ suppressed: true });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
