import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import type { QuizSummary } from '../quiz/model';
import { href, navigate } from '../router';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { importQuiz, ImportError } from '../transfer/quizTransfer';
import { BrowserHintBanner } from '../pwa/BrowserHints';
import { ExportButton } from './ExportButton';

type ImportState = { status: 'idle' } | { status: 'busy' } | { status: 'done'; title: string } | { status: 'failed'; message: string };

export function HomePage() {
  const storage = useStorage();
  const { quizzes, media } = storage;
  const [list, setList] = useState<QuizSummary[] | null>(null);
  const [importState, setImportState] = useState<ImportState>({ status: 'idle' });

  const reload = useCallback(async () => setList(await quizzes.list()), [quizzes]);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function create() {
    const quiz = await quizzes.create(t.home.newTitle);
    navigate({ name: 'quiz', id: quiz.id });
  }

  async function remove(q: QuizSummary) {
    if (!window.confirm(t.home.confirmDelete(q.title || t.quiz.untitled))) return;
    await quizzes.deleteQuiz(q.id);
    await media.removeUnreferenced();
    await reload();
  }

  async function onImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // dieselbe Datei erneut wählbar
    if (!file) return;
    setImportState({ status: 'busy' });
    try {
      const id = await importQuiz(storage, file);
      const quiz = await quizzes.get(id);
      setImportState({ status: 'done', title: quiz?.title || t.quiz.untitled });
    } catch (err) {
      console.error(err);
      const code = err instanceof ImportError ? err.code : 'unknown';
      setImportState({ status: 'failed', message: t.transfer.importErrors[code](file.name) });
    }
    await reload();
  }

  return (
    <section className="home">
      <div className="toolbar">
        <h2>{t.home.title}</h2>
        <div className="quiz-list__actions">
          <label className={`button${importState.status === 'busy' ? ' button--disabled' : ''}`} title={t.transfer.importHint}>
            {importState.status === 'busy' ? t.transfer.importing : t.transfer.import}
            <input
              type="file"
              accept=".zip,application/zip"
              className="visually-hidden"
              onChange={onImport}
              disabled={importState.status === 'busy'}
            />
          </label>
          <button className="button button--primary" onClick={create}>
            {t.home.create}
          </button>
        </div>
      </div>
      <BrowserHintBanner />
      {importState.status === 'done' && (
        <p className="notice" role="status">
          {t.transfer.imported(importState.title)}
        </p>
      )}
      {importState.status === 'failed' && (
        <p className="warning" role="alert">
          {importState.message}
        </p>
      )}
      {list && list.length === 0 && <p className="muted">{t.home.empty}</p>}
      {list && list.length > 0 && (
        <ul className="quiz-list">
          {list.map((q) => (
            <li key={q.id} className="card quiz-list__item">
              <div>
                <a className="quiz-list__title" href={href({ name: 'quiz', id: q.id })}>
                  {q.title || t.quiz.untitled}
                </a>
                <div className="muted">{t.home.summary(q.roundCount, q.questionCount)}</div>
              </div>
              <div className="quiz-list__actions">
                <a className="button" href={href({ name: 'present', id: q.id, step: 0 })}>
                  {t.home.present}
                </a>
                <ExportButton quizId={q.id} title={q.title} />
                <button className="button button--danger" onClick={() => remove(q)} aria-label={`${t.home.delete}: ${q.title}`}>
                  {t.home.delete}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
