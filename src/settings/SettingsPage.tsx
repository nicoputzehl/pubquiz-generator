import { useCallback, useEffect, useState } from 'react';
import { formatBytes } from '../format';
import { t } from '../strings/de';
import { useStorage } from '../storage/StorageProvider';
import { BrowserHintList } from '../pwa/BrowserHints';
import { getPersistenceStatus, requestPersistence, type PersistenceStatus } from '../storage/persistence';

type Props = {
  /** Austauschbar für Tests. */
  persistence?: { get: () => Promise<PersistenceStatus>; request: () => Promise<boolean | null> };
};

const defaultPersistence = { get: () => getPersistenceStatus(), request: () => requestPersistence() };

export function SettingsPage({ persistence = defaultPersistence }: Props) {
  const { info, media } = useStorage();
  const [status, setStatus] = useState<PersistenceStatus | null>(null);
  const [totals, setTotals] = useState<{ count: number; bytes: number } | null>(null);

  const refresh = useCallback(async () => {
    const [s, m] = await Promise.all([persistence.get(), media.totals()]);
    setStatus(s);
    setTotals(m);
  }, [persistence, media]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onRequest() {
    await persistence.request();
    await refresh();
  }

  return (
    <section className="settings">
      <h2>{t.settings.title}</h2>
      <h3>{t.settings.storageTitle}</h3>
      <ul className="settings__list">
        <li data-testid="persist-status">
          {status?.persisted === true && <>✅ {t.settings.persisted}</>}
          {status?.persisted === false && (
            <>
              ⚠️ {t.settings.notPersisted}{' '}
              <button onClick={onRequest}>{t.settings.requestPersist}</button>
            </>
          )}
          {status?.persisted === null && <>❔ {t.settings.persistUnknown}</>}
        </li>
        {status && <li>{t.settings.usage(formatBytes(status.usageBytes), formatBytes(status.quotaBytes))}</li>}
        {totals && <li data-testid="media-totals">{t.settings.media(totals.count, formatBytes(totals.bytes))}</li>}
        <li data-testid="db-info">{t.settings.database(info.sqliteVersion, info.schemaVersion)}</li>
      </ul>
      <BrowserHintList />
    </section>
  );
}
