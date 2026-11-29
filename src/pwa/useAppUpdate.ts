import { useRegisterSW } from 'virtual:pwa-register/react';
import { scheduleUpdateChecks } from './updateChecks';

export type AppUpdate = {
  /** Eine neue Version ist geladen und wartet auf Aktivierung. */
  updateAvailable: boolean;
  /** Neue Version aktivieren und Seite neu laden. */
  applyUpdate: () => void;
  /** Hinweis für diese Sitzung ausblenden. */
  dismiss: () => void;
};

/** Kapselt den Service Worker, damit Komponenten ohne virtuelles PWA-Modul testbar bleiben. */
export function useAppUpdate(): AppUpdate {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) scheduleUpdateChecks(registration);
    },
  });

  return {
    updateAvailable: needRefresh,
    applyUpdate: () => void updateServiceWorker(true),
    dismiss: () => setNeedRefresh(false),
  };
}
