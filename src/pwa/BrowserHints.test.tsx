import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserHintBanner, BrowserHintList } from './BrowserHints';
import type { BrowserEnv } from './browserDetect';

const safariTab: BrowserEnv = {
  userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15',
  vendor: 'Apple Computer, Inc.',
  isBrave: false,
  standalone: false,
};
const chromeTab: BrowserEnv = { ...safariTab, userAgent: 'Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36', vendor: 'Google Inc.' };

beforeEach(() => localStorage.clear());

describe('BrowserHintBanner', () => {
  it('zeigt wichtige Hinweise, bis sie bestätigt sind – auch nach neuem Laden', async () => {
    const { unmount } = render(<BrowserHintBanner env={safariTab} />);
    const banner = screen.getByRole('complementary', { name: 'Hinweis zum Browser' });
    expect(banner).toHaveTextContent('Zum Dock hinzufügen');

    await userEvent.click(screen.getByRole('button', { name: 'Verstanden' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    unmount();

    render(<BrowserHintBanner env={safariTab} />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('zeigt keine bloßen Tipps', () => {
    render(<BrowserHintBanner env={chromeTab} />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});

describe('BrowserHintList', () => {
  it('listet alle Hinweise unabhängig vom Bestätigen', async () => {
    localStorage.setItem('pubquiz.hint.safari-install', 'dismissed');
    render(<BrowserHintList env={safariTab} />);
    expect(screen.getByRole('heading', { name: 'Hinweise zu diesem Browser' })).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent('eigenen Speicher');
  });

  it('zeigt nichts, wenn es nichts zu sagen gibt', () => {
    const { container } = render(<BrowserHintList env={{ ...chromeTab, standalone: true }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
