import { useCallback, useEffect, useState } from 'react';
import type { QuizSummary } from '../quiz/model';
import { href, navigate } from '../router';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';

export function HomePage() {
  const { quizzes, media } = useStorage();
  const [list, setList] = useState<QuizSummary[] | null>(null);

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

  return (
    <section className="home">
      <div className="toolbar">
        <h2>{t.home.title}</h2>
        <button className="button button--primary" onClick={create}>
          {t.home.create}
        </button>
      </div>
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
