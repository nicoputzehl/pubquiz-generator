import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { t } from '../strings/de';
import { createQuizRepository, type QuizRepository } from '../quiz/quizRepository';
import { createMediaRepository, type MediaRepository } from './mediaRepository';
import { createOpfsMediaStore, type MediaStore } from './mediaStore';
import { requestPersistence } from './persistence';
import { startWorkerDatabase } from './workerDatabase';
import { StorageError, type Database, type DbInfo, type StorageErrorCode } from './types';

export type Storage = {
  db: Database;
  info: DbInfo;
  media: MediaRepository;
  quizzes: QuizRepository;
};

/** Baut alle Repositories auf einer Datenbank auf – auch für Tests mit In-Memory-DB. */
export function createStorage(db: Database, info: DbInfo, mediaStore: MediaStore): Storage {
  return { db, info, media: createMediaRepository(db, mediaStore), quizzes: createQuizRepository(db) };
}

const StorageContext = createContext<Storage | null>(null);

export function useStorage(): Storage {
  const s = useContext(StorageContext);
  if (!s) throw new Error('useStorage außerhalb von <StorageProvider>');
  return s;
}

/** Baut den echten Browser-Speicher. Einmal pro Seite. */
let browserStorage: Promise<Storage> | undefined;
export function openBrowserStorage(): Promise<Storage> {
  browserStorage ??= (async () => {
    const { db, info } = await startWorkerDatabase();
    const storage = createStorage(db, info, createOpfsMediaStore());
    // Verwaiste Medien (z. B. nach Absturz mitten im Upload) aufräumen – bevor die App
    // bedienbar ist, damit kein gerade hochgeladenes Bild erwischt wird.
    await storage.media.removeUnreferenced().catch(() => 0);
    void requestPersistence().catch(() => {});
    if (import.meta.env.VITE_E2E) (window as unknown as { __storage: Storage }).__storage = storage;
    return storage;
  })();
  return browserStorage;
}

type State = { status: 'loading' } | { status: 'ready'; storage: Storage } | { status: 'error'; code: StorageErrorCode; detail: string };

export function StorageProvider({ children, open = openBrowserStorage }: { children: ReactNode; open?: () => Promise<Storage> }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    open().then(
      (storage) => alive && setState({ status: 'ready', storage }),
      (e) => alive && setState({ status: 'error', code: e instanceof StorageError ? e.code : 'unknown', detail: String(e?.message ?? e) }),
    );
    return () => {
      alive = false;
    };
  }, [open]);

  if (state.status === 'loading') return <p className="storage-message">{t.storage.loading}</p>;
  if (state.status === 'error')
    return (
      <div className="storage-message" role="alert">
        <h2>{t.storage.errorTitle}</h2>
        <p>{t.storage.errors[state.code]}</p>
        <details>
          <summary>{t.storage.details}</summary>
          <code>{state.detail}</code>
        </details>
      </div>
    );
  return <StorageContext.Provider value={state.storage}>{children}</StorageContext.Provider>;
}
