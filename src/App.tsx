import { useState } from 'react';
import { t } from './strings/de';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { useAppUpdate } from './pwa/useAppUpdate';
import { SettingsPage } from './settings/SettingsPage';
import { StorageProvider, type Storage } from './storage/StorageProvider';
import './App.css';

type View = 'home' | 'settings';

type Props = {
  /** Austauschbar für Tests; Standard ist der Browser-Speicher (Worker + OPFS). */
  openStorage?: () => Promise<Storage>;
};

export function App({ openStorage }: Props) {
  const update = useAppUpdate();
  const [view, setView] = useState<View>('home');

  return (
    <div className="app">
      <header className="app__header">
        <h1>{t.app.title}</h1>
        <nav aria-label={t.nav.label} className="app__nav">
          {(['home', 'settings'] as const).map((v) => (
            <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}>
              {t.nav[v]}
            </button>
          ))}
        </nav>
      </header>
      <main className="app__main">
        <StorageProvider {...(openStorage ? { open: openStorage } : {})}>
          {view === 'home' && <p className="app__empty">{t.home.empty}</p>}
          {view === 'settings' && <SettingsPage />}
        </StorageProvider>
      </main>
      <UpdatePrompt {...update} />
    </div>
  );
}
