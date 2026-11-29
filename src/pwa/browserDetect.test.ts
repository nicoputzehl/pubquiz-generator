import { describe, expect, it } from 'vitest';
import { browserHints, detectBrowser, type BrowserEnv } from './browserDetect';

const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15';
const EDGE_UA = `${CHROME_UA} Edg/140.0.0.0`;

const env = (o: Partial<BrowserEnv>): BrowserEnv => ({
  userAgent: CHROME_UA,
  vendor: 'Google Inc.',
  isBrave: false,
  standalone: false,
  ...o,
});

describe('detectBrowser', () => {
  it('erkennt Chrome, Edge, Brave und Safari', () => {
    expect(detectBrowser(env({}))).toBe('chromium');
    expect(detectBrowser(env({ userAgent: EDGE_UA }))).toBe('chromium');
    // Brave gibt sich im User-Agent als Chrome aus
    expect(detectBrowser(env({ isBrave: true }))).toBe('brave');
    expect(detectBrowser(env({ userAgent: SAFARI_UA, vendor: 'Apple Computer, Inc.' }))).toBe('safari');
  });

  it('hält Chrome auf dem Mac nicht für Safari', () => {
    expect(detectBrowser(env({ vendor: 'Google Inc.', userAgent: CHROME_UA }))).toBe('chromium');
  });
});

describe('browserHints', () => {
  it('Brave: Warnung vor „Daten beim Beenden löschen“ – wichtig', () => {
    const hints = browserHints(env({ isBrave: true }));
    expect(hints.map((h) => [h.id, h.important])).toEqual([['brave-clear-on-exit', true]]);
  });

  it('Safari im normalen Tab: installieren, Speicher ist getrennt – wichtig', () => {
    const hints = browserHints(env({ userAgent: SAFARI_UA, vendor: 'Apple Computer, Inc.' }));
    expect(hints.map((h) => [h.id, h.important])).toEqual([['safari-install', true]]);
  });

  it('installierte Safari-App: nur der Hinweis auf den getrennten Speicher', () => {
    const hints = browserHints(env({ userAgent: SAFARI_UA, vendor: 'Apple Computer, Inc.', standalone: true }));
    expect(hints.map((h) => [h.id, h.important])).toEqual([['safari-separate', false]]);
  });

  it('Chrome/Edge im Tab: Tipp zum Installieren; installiert: nichts', () => {
    expect(browserHints(env({})).map((h) => [h.id, h.important])).toEqual([['install', false]]);
    expect(browserHints(env({ standalone: true }))).toEqual([]);
  });
});
