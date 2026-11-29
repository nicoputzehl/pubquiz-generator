import { t } from '../strings/de';
import type { AppUpdate } from './useAppUpdate';
import './UpdatePrompt.css';

type Props = AppUpdate & {
  /** Während einer Präsentation nie anzeigen (SPEC §1). */
  suppressed?: boolean;
};

export function UpdatePrompt({ updateAvailable, applyUpdate, dismiss, suppressed = false }: Props) {
  if (!updateAvailable || suppressed) return null;
  return (
    <div role="status" className="update-prompt">
      <span>{t.update.available}</span>
      <button className="update-prompt__primary" onClick={applyUpdate}>
        {t.update.reload}
      </button>
      <button onClick={dismiss}>{t.update.later}</button>
    </div>
  );
}
