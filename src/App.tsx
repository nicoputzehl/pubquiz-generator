import { t } from './strings/de';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { useAppUpdate } from './pwa/useAppUpdate';
import './App.css';

export function App() {
  const update = useAppUpdate();
  return (
    <div className="app">
      <header className="app__header">
        <h1>{t.app.title}</h1>
      </header>
      <main className="app__main">
        <p className="app__empty">{t.home.empty}</p>
      </main>
      <UpdatePrompt {...update} />
    </div>
  );
}
