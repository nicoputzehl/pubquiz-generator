import { useState } from 'react';
import { MAX_OPTIONS, MIN_OPTIONS, optionLetter, type Question } from '../quiz/model';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { AutoSaveField } from './AutoSaveField';

/** Optionen einer Multiple-Choice-Frage: Text, „richtig“-Markierung, hinzufügen/löschen. */
export function ChoiceOptionsEditor({ question, onChanged }: { question: Question; onChanged: () => Promise<void> }) {
  const { quizzes } = useStorage();
  const [focusId, setFocusId] = useState<string | null>(null);
  /** Sofort angezeigte Auswahl, bis die gespeicherten Daten nachgeladen sind (kein Flackern). */
  const [pendingCorrect, setPendingCorrect] = useState<string | null>(null);
  const { options } = question;
  const isCorrect = (id: string, saved: boolean) => (pendingCorrect ? id === pendingCorrect : saved);
  const hasCorrect = options.some((o) => isCorrect(o.id, o.correct));

  async function markCorrect(id: string) {
    setPendingCorrect(id);
    try {
      await quizzes.setCorrectOption(id);
      await onChanged();
    } finally {
      setPendingCorrect(null);
    }
  }

  async function add() {
    const o = await quizzes.addOption(question.id);
    setFocusId(o.id);
    await onChanged();
  }

  return (
    <fieldset className="options">
      <legend>{t.quiz.options}</legend>
      <small className="field__hint">{t.quiz.optionsHint}</small>
      {options.map((o, i) => {
        const letter = optionLetter(i);
        const correct = isCorrect(o.id, o.correct);
        return (
          <div key={o.id} className={`option-row${correct ? ' option-row--correct' : ''}`}>
            <input
              type="radio"
              name={`correct-${question.id}`}
              checked={correct}
              aria-label={t.quiz.optionCorrect(letter)}
              onChange={() => void markCorrect(o.id)}
            />
            <AutoSaveField
              label={t.quiz.option(letter)}
              value={o.text}
              autoFocus={focusId === o.id}
              onSave={(text) => quizzes.updateOption(o.id, { text })}
            />
            <button
              className="button button--danger button--small"
              aria-label={t.quiz.deleteOption(letter)}
              disabled={options.length <= MIN_OPTIONS}
              onClick={async () => {
                await quizzes.deleteOption(o.id);
                await onChanged();
              }}
            >
              ×
            </button>
          </div>
        );
      })}
      {!hasCorrect && (
        <p className="warning" role="status">
          {t.quiz.noCorrectOption}
        </p>
      )}
      <button className="button button--small" onClick={add} disabled={options.length >= MAX_OPTIONS}>
        {t.quiz.addOption}
      </button>
    </fieldset>
  );
}
