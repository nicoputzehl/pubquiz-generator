import { t } from './strings/de';
import { HomePage } from './editor/HomePage';
import { QuizEditor } from './editor/QuizEditor';
import { Presentation } from './presentation/Presentation';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { useAppUpdate } from './pwa/useAppUpdate';
import { href, useRoute } from './router';
import { SettingsPage } from './settings/SettingsPage';
import { StorageProvider, type Storage } from './storage/StorageProvider';
import './App.css';
import './editor/editor.css';

type Props = {
  /** Austauschbar für Tests; Standard ist der Browser-Speicher (Worker + OPFS). */
  openStorage?: () => Promise<Storage>;
};

export function App({ openStorage }: Props) {
  const update = useAppUpdate();
  const [route] = useRoute();
  const presenting = route.name === 'present';

  return (
    <StorageProvider {...(openStorage ? { open: openStorage } : {})}>
      {presenting ? (
        <Presentation id={route.id} step={route.step} />
      ) : (
        <div className="app">
          <header className="app__header">
            <h1>{t.app.title}</h1>
            <nav aria-label={t.nav.label} className="app__nav">
              <a href={href({ name: 'home' })} aria-current={route.name === 'home' || route.name === 'quiz' ? 'page' : undefined}>
                {t.nav.home}
              </a>
              <a href={href({ name: 'settings' })} aria-current={route.name === 'settings' ? 'page' : undefined}>
                {t.nav.settings}
              </a>
            </nav>
          </header>
          <main className="app__main">
            {route.name === 'home' && <HomePage />}
            {route.name === 'quiz' && <QuizEditor key={route.id} id={route.id} />}
            {route.name === 'settings' && <SettingsPage />}
          </main>
        </div>
      )}
      {/* Nie während einer Präsentation (SPEC §1) */}
      <UpdatePrompt {...update} suppressed={presenting} />
    </StorageProvider>
  );
}
