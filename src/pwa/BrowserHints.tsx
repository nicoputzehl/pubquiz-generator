import { useMemo, useState } from 'react';
import { href } from '../router';
import { t } from '../strings/de';
import { browserHints, currentBrowserEnv, type BrowserEnv, type HintId } from './browserDetect';

const key = (id: HintId) => `pubquiz.hint.${id}`;

// localStorage kann fehlen oder werfen (z. B. gesperrte Website-Daten) – dann eben jedes Mal zeigen
function isDismissed(id: HintId) {
  try {
    return localStorage.getItem(key(id)) === 'dismissed';
  } catch {
    return false;
  }
}
function rememberDismissed(id: HintId) {
  try {
    localStorage.setItem(key(id), 'dismissed');
  } catch {
    /* egal */
  }
}

/** Wichtige Hinweise (drohender Datenverlust) als Banner auf der Startseite, bis „Verstanden“. */
export function BrowserHintBanner({ env }: { env?: BrowserEnv }) {
  const all = useMemo(() => browserHints(env ?? currentBrowserEnv()), [env]);
  const [dismissed, setDismissed] = useState(() => new Set(all.filter((h) => isDismissed(h.id)).map((h) => h.id)));
  const visible = all.filter((h) => h.important && !dismissed.has(h.id));
  if (visible.length === 0) return null;

  function dismiss() {
    for (const h of visible) rememberDismissed(h.id);
    setDismissed(new Set([...dismissed, ...visible.map((h) => h.id)]));
  }

  return (
    <aside className="card hint-banner" aria-label={t.hints.bannerLabel}>
      {visible.map((h) => (
        <p key={h.id}>⚠️ {t.hints[h.id]}</p>
      ))}
      <div className="hint-banner__actions">
        <a href={href({ name: 'settings' })}>{t.hints.more}</a>
        <button className="button button--small" onClick={dismiss}>
          {t.hints.dismiss}
        </button>
      </div>
    </aside>
  );
}

/** Alle Hinweise für diesen Browser, für die Einstellungen. */
export function BrowserHintList({ env }: { env?: BrowserEnv }) {
  const hints = useMemo(() => browserHints(env ?? currentBrowserEnv()), [env]);
  if (hints.length === 0) return null;
  return (
    <>
      <h3>{t.hints.title}</h3>
      <ul className="settings__list">
        {hints.map((h) => (
          <li key={h.id}>
            {h.important ? '⚠️' : 'ℹ️'} {t.hints[h.id]}
          </li>
        ))}
      </ul>
    </>
  );
}
