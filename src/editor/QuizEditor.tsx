import { useCallback, useEffect, useState } from 'react';
import type { QuestionType, QuizTree, RoundWithQuestions } from '../quiz/model';
import { ChoiceOptionsEditor } from './ChoiceOptionsEditor';
import { ImageQuestionEditor } from './ImageQuestionEditor';
import { MediaQuestionEditor } from './MediaQuestionEditor';
import { href } from '../router';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { AutoSaveField } from './AutoSaveField';

export function QuizEditor({ id }: { id: string }) {
  const { quizzes } = useStorage();
  const [tree, setTree] = useState<QuizTree | null | undefined>(undefined);
  /** Neu angelegtes Element, dessen erstes Feld den Fokus bekommt. */
  const [focusId, setFocusId] = useState<string | null>(null);

  const reload = useCallback(async () => setTree((await quizzes.get(id)) ?? null), [quizzes, id]);
  useEffect(() => {
    void reload();
  }, [reload]);

  if (tree === undefined) return null;
  if (tree === null)
    return (
      <section>
        <a href={href({ name: 'home' })}>{t.quiz.back}</a>
        <p role="alert">{t.quiz.notFound}</p>
      </section>
    );

  const canPresent = tree.rounds.length > 0;

  async function addRound() {
    const r = await quizzes.addRound(id);
    setFocusId(r.id);
    await reload();
  }

  return (
    <section className="editor">
      <div className="toolbar">
        <a href={href({ name: 'home' })}>{t.quiz.back}</a>
        {canPresent ? (
          <a className="button button--primary" href={href({ name: 'present', id, step: 0 })}>
            {t.quiz.present}
          </a>
        ) : (
          <span className="muted">{t.quiz.presentDisabled}</span>
        )}
      </div>

      <div className="card">
        <AutoSaveField label={t.quiz.title} value={tree.title} onSave={(title) => quizzes.updateQuiz(id, { title })} />
        <AutoSaveField
          label={t.quiz.intro}
          value={tree.intro}
          multiline
          hint={t.quiz.markdownHint}
          onSave={(intro) => quizzes.updateQuiz(id, { intro })}
        />
        <AutoSaveField
          label={t.quiz.outro}
          value={tree.outro ?? ''}
          multiline
          placeholder={t.presentation.defaultOutro}
          hint={`${t.quiz.outroHint} ${t.quiz.markdownHint}`}
          onSave={(outro) => quizzes.updateQuiz(id, { outro: outro.trim() ? outro : null })}
        />
      </div>

      <h2>{t.quiz.rounds}</h2>
      {tree.rounds.length === 0 && <p className="muted">{t.quiz.noRounds}</p>}
      {tree.rounds.map((round, i) => (
        <RoundEditor
          key={round.id}
          round={round}
          number={i + 1}
          focusId={focusId}
          onFocusNew={setFocusId}
          onChanged={reload}
        />
      ))}
      <button className="button" onClick={addRound}>
        {t.quiz.addRound}
      </button>
    </section>
  );
}

function RoundEditor({
  round,
  number,
  focusId,
  onFocusNew,
  onChanged,
}: {
  round: RoundWithQuestions;
  number: number;
  focusId: string | null;
  onFocusNew: (id: string) => void;
  onChanged: () => Promise<void>;
}) {
  const { quizzes, media } = useStorage();

  async function addQuestion(type: QuestionType) {
    const q = await quizzes.addQuestion(round.id, type);
    onFocusNew(q.id);
    await onChanged();
  }

  async function removeRound() {
    if (!window.confirm(t.quiz.confirmDeleteRound(number))) return;
    await quizzes.deleteRound(round.id);
    await media.removeUnreferenced();
    await onChanged();
  }

  async function removeQuestion(questionId: string, n: number) {
    if (!window.confirm(t.quiz.confirmDeleteQuestion(n))) return;
    await quizzes.deleteQuestion(questionId);
    await media.removeUnreferenced();
    await onChanged();
  }

  return (
    <article className="card round" aria-label={t.quiz.roundHeading(number)}>
      <div className="toolbar">
        <h3>{t.quiz.roundHeading(number)}</h3>
        <button className="button button--danger" onClick={removeRound}>
          {t.quiz.deleteRound}
        </button>
      </div>
      <AutoSaveField
        label={t.quiz.roundTitle}
        value={round.title}
        autoFocus={focusId === round.id}
        onSave={(title) => quizzes.updateRound(round.id, { title })}
      />
      <AutoSaveField
        label={t.quiz.roundIntro}
        value={round.intro}
        multiline
        hint={t.quiz.markdownHint}
        onSave={(intro) => quizzes.updateRound(round.id, { intro })}
      />

      {round.questions.length === 0 && <p className="muted">{t.quiz.noQuestions}</p>}
      <ol className="questions">
        {round.questions.map((q, qi) => (
          <li key={q.id} className="question" aria-label={t.quiz.questionHeading(qi + 1)}>
            <div className="toolbar">
              <h4>
                {t.quiz.questionHeading(qi + 1)} <span className="badge">{t.quiz.questionType[q.type]}</span>
              </h4>
              <button className="button button--danger button--small" onClick={() => removeQuestion(q.id, qi + 1)}>
                {t.quiz.deleteQuestion}
              </button>
            </div>
            <AutoSaveField
              label={t.quiz.questionText}
              value={q.text}
              multiline
              autoFocus={focusId === q.id}
              onSave={(text) => quizzes.updateQuestion(q.id, { text })}
            />
            {q.type === 'choice' ? (
              <ChoiceOptionsEditor question={q} onChanged={onChanged} />
            ) : q.type === 'image' ? (
              <ImageQuestionEditor question={q} onChanged={onChanged} />
            ) : q.type === 'video' || q.type === 'sound' ? (
              <MediaQuestionEditor question={q as typeof q & { type: 'video' | 'sound' }} onChanged={onChanged} />
            ) : (
              <AutoSaveField
                label={t.quiz.questionAnswer}
                value={q.answer}
                onSave={(answer) => quizzes.updateQuestion(q.id, { answer })}
              />
            )}
          </li>
        ))}
      </ol>
      <div className="button-row">
        <button className="button" onClick={() => addQuestion('open')}>
          {t.quiz.addQuestion}
        </button>
        <button className="button" onClick={() => addQuestion('choice')}>
          {t.quiz.addChoiceQuestion}
        </button>
        <button className="button" onClick={() => addQuestion('image')}>
          {t.quiz.addImageQuestion}
        </button>
        <button className="button" onClick={() => addQuestion('video')}>
          {t.quiz.addVideoQuestion}
        </button>
        <button className="button" onClick={() => addQuestion('sound')}>
          {t.quiz.addSoundQuestion}
        </button>
      </div>
    </article>
  );
}
