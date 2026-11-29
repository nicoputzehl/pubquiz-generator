import { useCallback, useEffect, useMemo, useState } from 'react';
import { fieldId } from '../quiz/fieldIds';
import type { QuestionType, QuizTree, RoundWithQuestions } from '../quiz/model';
import { validateQuiz, type Problem } from '../quiz/validateQuiz';
import { href } from '../router';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { AutoSaveField } from './AutoSaveField';
import { ChoiceOptionsEditor } from './ChoiceOptionsEditor';
import { EditorContext } from './EditorContext';
import { ExportButton } from './ExportButton';
import { ImageQuestionEditor } from './ImageQuestionEditor';
import { MediaQuestionEditor } from './MediaQuestionEditor';
import { DragHandle, SortableList, type DragHandleProps } from './SortableList';

/** Springt zum Feld eines Problems und setzt den Fokus (SPEC §5). */
function jumpTo(target: string) {
  const el = document.getElementById(target);
  if (!el) return;
  el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  el.focus({ preventScroll: true });
}

export function QuizEditor({ id }: { id: string }) {
  const { quizzes } = useStorage();
  const [tree, setTree] = useState<QuizTree | null | undefined>(undefined);
  /** Neu angelegtes Element, dessen erstes Feld den Fokus bekommt. */
  const [focusId, setFocusId] = useState<string | null>(null);

  const reload = useCallback(async () => setTree((await quizzes.get(id)) ?? null), [quizzes, id]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const editorContext = useMemo(() => ({ refresh: reload }), [reload]);
  const problems = useMemo(() => (tree ? validateQuiz(tree) : []), [tree]);

  if (tree === undefined) return null;
  if (tree === null)
    return (
      <section>
        <a href={href({ name: 'home' })}>{t.quiz.back}</a>
        <p role="alert">{t.quiz.notFound}</p>
      </section>
    );

  async function addRound() {
    const r = await quizzes.addRound(id);
    setFocusId(r.id);
    await reload();
  }

  return (
    <EditorContext.Provider value={editorContext}>
      <section className="editor">
        <div className="toolbar">
          <a href={href({ name: 'home' })}>{t.quiz.back}</a>
          <div className="quiz-list__actions">
            <ExportButton quizId={id} title={tree.title} />
            {problems.length === 0 ? (
              <a className="button button--primary" href={href({ name: 'present', id, step: 0 })}>
                {t.quiz.present}
              </a>
            ) : (
              <button className="button button--primary" disabled aria-describedby="problems-summary">
                {t.quiz.present}
              </button>
            )}
          </div>
        </div>

        {problems.length > 0 && <ProblemList problems={problems} />}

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
        <SortableList
          items={tree.rounds}
          onReorder={async (ids) => {
            await quizzes.reorderRounds(id, ids);
            await reload();
          }}
          itemAs="article"
          itemProps={(round, i) => ({
            id: fieldId.round(round.id),
            tabIndex: -1,
            className: 'card round',
            'aria-label': t.quiz.roundHeading(i + 1),
          })}
        >
          {(round, i, handle) => (
            <RoundEditor round={round} number={i + 1} handle={handle} focusId={focusId} onFocusNew={setFocusId} onChanged={reload} />
          )}
        </SortableList>
        <button id={fieldId.addRound()} className="button" onClick={addRound}>
          {t.quiz.addRound}
        </button>
      </section>
    </EditorContext.Provider>
  );
}

function ProblemList({ problems }: { problems: Problem[] }) {
  return (
    <details className="card problems">
      <summary id="problems-summary">⚠️ {t.validation.summary(problems.length)}</summary>
      <p className="muted">{t.validation.jumpHint}</p>
      <ul>
        {problems.map((p) => (
          <li key={p.key}>
            <button className="problems__item" onClick={() => jumpTo(p.target)}>
              <span className="problems__where">{p.where}</span> {p.message}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function RoundEditor({
  round,
  number,
  handle,
  focusId,
  onFocusNew,
  onChanged,
}: {
  round: RoundWithQuestions;
  number: number;
  handle: DragHandleProps;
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

  async function duplicateQuestion(questionId: string) {
    const copy = await quizzes.duplicateQuestion(questionId);
    onFocusNew(copy.id);
    await onChanged();
  }

  return (
    <>
      <div className="toolbar">
        <h3 className="with-handle">
          <DragHandle label={t.sortable.moveRound(number)} {...handle} />
          {t.quiz.roundHeading(number)}
        </h3>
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
        <SortableList
          items={round.questions}
          onReorder={async (ids) => {
            await quizzes.reorderQuestions(round.id, ids);
            await onChanged();
          }}
          itemAs="li"
          itemProps={(_, qi) => ({ className: 'question', 'aria-label': t.quiz.questionHeading(qi + 1) })}
        >
          {(q, qi, qHandle) => (
            <>
              <div className="toolbar">
                <h4 className="with-handle">
                  <DragHandle label={t.sortable.moveQuestion(qi + 1)} {...qHandle} />
                  {t.quiz.questionHeading(qi + 1)} <span className="badge">{t.quiz.questionType[q.type]}</span>
                </h4>
                <div className="button-row">
                  <button
                    className="button button--small"
                    aria-label={t.quiz.duplicateQuestionLabel(qi + 1)}
                    onClick={() => duplicateQuestion(q.id)}
                  >
                    {t.quiz.duplicateQuestion}
                  </button>
                  <button className="button button--danger button--small" onClick={() => removeQuestion(q.id, qi + 1)}>
                    {t.quiz.deleteQuestion}
                  </button>
                </div>
              </div>
              <AutoSaveField
                id={fieldId.questionText(q.id)}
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
                  id={fieldId.questionAnswer(q.id)}
                  label={t.quiz.questionAnswer}
                  value={q.answer}
                  onSave={(answer) => quizzes.updateQuestion(q.id, { answer })}
                />
              )}
            </>
          )}
        </SortableList>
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
    </>
  );
}
