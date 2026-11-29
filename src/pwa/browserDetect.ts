/**
 * Browser-spezifische Hinweise (SPEC §1): Brave löscht ggf. Daten beim Beenden,
 * Safari trennt den Speicher von Tab und installierter App.
 */
export type BrowserEnv = {
  userAgent: string;
  vendor: string;
  /** Brave gibt sich im User-Agent als Chrome aus, hat aber `navigator.brave`. */
  isBrave: boolean;
  /** Läuft als installierte App (eigenes Fenster). */
  standalone: boolean;
};

export type BrowserKind = 'brave' | 'safari' | 'chromium' | 'other';

export type HintId = 'brave-clear-on-exit' | 'safari-install' | 'safari-separate' | 'install';

/** `important`: Datenverlust droht → auch als Banner auf der Startseite. */
export type Hint = { id: HintId; important: boolean };

export function detectBrowser(env: BrowserEnv): BrowserKind {
  if (env.isBrave) return 'brave';
  const ua = env.userAgent;
  if (/Chrome\/|Chromium\/|Edg\//.test(ua)) return 'chromium';
  if (env.vendor.startsWith('Apple') && /Safari\//.test(ua)) return 'safari';
  return 'other';
}

export function browserHints(env: BrowserEnv): Hint[] {
  switch (detectBrowser(env)) {
    case 'brave':
      return [{ id: 'brave-clear-on-exit', important: true }];
    case 'safari':
      return env.standalone ? [{ id: 'safari-separate', important: false }] : [{ id: 'safari-install', important: true }];
    case 'chromium':
      return env.standalone ? [] : [{ id: 'install', important: false }];
    default:
      return [];
  }
}

/** Umgebung des echten Browsers. */
export function currentBrowserEnv(): BrowserEnv {
  const nav = navigator as Navigator & { brave?: unknown; standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    vendor: nav.vendor ?? '',
    isBrave: nav.brave !== undefined,
    standalone: window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true,
  };
}
