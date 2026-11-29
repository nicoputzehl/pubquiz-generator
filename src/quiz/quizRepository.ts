import type { Database, SqlValue, Statement } from '../storage/types';
import type {
  Question,
  QuestionPatch,
  Quiz,
  QuizPatch,
  QuizSummary,
  QuizTree,
  Round,
  RoundPatch,
} from './model';

type QuizRow = { id: string; title: string; intro: string; outro: string | null; created_at: string; updated_at: string };
type RoundRow = { id: string; quiz_id: string; position: number; title: string; intro: string };
type QuestionRow = { id: string; round_id: string; position: number; type: string; text: string; answer: string };

const toQuiz = (r: QuizRow): Quiz => ({
  id: r.id,
  title: r.title,
  intro: r.intro,
  outro: r.outro,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const toRound = (r: RoundRow): Round => ({ id: r.id, quizId: r.quiz_id, position: r.position, title: r.title, intro: r.intro });
const toQuestion = (r: QuestionRow): Question => ({
  id: r.id,
  roundId: r.round_id,
  position: r.position,
  type: r.type as Question['type'],
  text: r.text,
  answer: r.answer,
});

/** Baut `SET a = ?, b = ?` nur aus erlaubten Feldern (Schutz vor beliebigen Spaltennamen). */
function setClause<P extends object>(patch: P, columns: Record<keyof P, string>): { sql: string; values: SqlValue[] } {
  const parts: string[] = [];
  const values: SqlValue[] = [];
  for (const key of Object.keys(columns) as (keyof P)[]) {
    if (key in patch && patch[key] !== undefined) {
      parts.push(`${columns[key]} = ?`);
      values.push(patch[key] as SqlValue);
    }
  }
  return { sql: parts.join(', '), values };
}

const QUIZ_COLUMNS: Record<keyof QuizPatch, string> = { title: 'title', intro: 'intro', outro: 'outro' };
const ROUND_COLUMNS: Record<keyof RoundPatch, string> = { title: 'title', intro: 'intro' };
const QUESTION_COLUMNS: Record<keyof QuestionPatch, string> = { text: 'text', answer: 'answer' };

export type QuizRepository = ReturnType<typeof createQuizRepository>;

/**
 * Zugriff auf Quiz, Runden und Fragen. Jede Änderung setzt `updated_at` des Quiz
 * in derselben Transaktion – die Quizliste sortiert danach.
 */
export function createQuizRepository(db: Database, deps: { uuid?: () => string; now?: () => Date } = {}) {
  const uuid = deps.uuid ?? (() => crypto.randomUUID());
  const now = () => (deps.now ?? (() => new Date()))().toISOString();

  const touchQuiz = (quizId: string): Statement => ({ sql: 'UPDATE quiz SET updated_at = ? WHERE id = ?', bind: [now(), quizId] });
  const touchQuizOfRound = (roundId: string): Statement => ({
    sql: 'UPDATE quiz SET updated_at = ? WHERE id = (SELECT quiz_id FROM round WHERE id = ?)',
    bind: [now(), roundId],
  });
  const touchQuizOfQuestion = (questionId: string): Statement => ({
    sql: `UPDATE quiz SET updated_at = ? WHERE id =
            (SELECT r.quiz_id FROM round r JOIN question q ON q.round_id = r.id WHERE q.id = ?)`,
    bind: [now(), questionId],
  });

  return {
    async list(): Promise<QuizSummary[]> {
      const rows = await db.query<{ id: string; title: string; updated_at: string; round_count: number; question_count: number }>(`
        SELECT q.id, q.title, q.updated_at,
               (SELECT COUNT(*) FROM round r WHERE r.quiz_id = q.id) AS round_count,
               (SELECT COUNT(*) FROM question x JOIN round r ON x.round_id = r.id WHERE r.quiz_id = q.id) AS question_count
        FROM quiz q
        ORDER BY q.updated_at DESC, q.id`);
      return rows.map((r) => ({
        id: r.id,
        title: r.title,
        updatedAt: r.updated_at,
        roundCount: r.round_count,
        questionCount: r.question_count,
      }));
    },

    async create(title: string): Promise<Quiz> {
      const ts = now();
      const quiz: Quiz = { id: uuid(), title, intro: '', outro: null, createdAt: ts, updatedAt: ts };
      await db.run('INSERT INTO quiz (id, title, intro, outro, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [
        quiz.id,
        quiz.title,
        quiz.intro,
        quiz.outro,
        quiz.createdAt,
        quiz.updatedAt,
      ]);
      return quiz;
    },

    /** Lädt ein Quiz mit allen Runden und Fragen in Reihenfolge. */
    async get(id: string): Promise<QuizTree | undefined> {
      const [quizRow] = await db.query<QuizRow>('SELECT * FROM quiz WHERE id = ?', [id]);
      if (!quizRow) return undefined;
      const rounds = (await db.query<RoundRow>('SELECT * FROM round WHERE quiz_id = ? ORDER BY position, id', [id])).map(toRound);
      const questions = (
        await db.query<QuestionRow>(
          `SELECT q.* FROM question q JOIN round r ON q.round_id = r.id
           WHERE r.quiz_id = ? ORDER BY q.position, q.id`,
          [id],
        )
      ).map(toQuestion);
      return {
        ...toQuiz(quizRow),
        rounds: rounds.map((r) => ({ ...r, questions: questions.filter((q) => q.roundId === r.id) })),
      };
    },

    async updateQuiz(id: string, patch: QuizPatch): Promise<void> {
      const set = setClause(patch, QUIZ_COLUMNS);
      if (!set.sql) return;
      await db.run(`UPDATE quiz SET ${set.sql}, updated_at = ? WHERE id = ?`, [...set.values, now(), id]);
    },

    async deleteQuiz(id: string): Promise<void> {
      await db.run('DELETE FROM quiz WHERE id = ?', [id]);
    },

    async addRound(quizId: string, title = ''): Promise<Round> {
      const [{ next }] = await db.query<{ next: number }>(
        'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM round WHERE quiz_id = ?',
        [quizId],
      );
      const round: Round = { id: uuid(), quizId, position: next, title, intro: '' };
      await db.batch([
        {
          sql: 'INSERT INTO round (id, quiz_id, position, title, intro) VALUES (?, ?, ?, ?, ?)',
          bind: [round.id, quizId, round.position, round.title, round.intro],
        },
        touchQuiz(quizId),
      ]);
      return round;
    },

    async updateRound(id: string, patch: RoundPatch): Promise<void> {
      const set = setClause(patch, ROUND_COLUMNS);
      if (!set.sql) return;
      await db.batch([{ sql: `UPDATE round SET ${set.sql} WHERE id = ?`, bind: [...set.values, id] }, touchQuizOfRound(id)]);
    },

    async deleteRound(id: string): Promise<void> {
      await db.batch([touchQuizOfRound(id), { sql: 'DELETE FROM round WHERE id = ?', bind: [id] }]);
    },

    async addQuestion(roundId: string): Promise<Question> {
      const [{ next }] = await db.query<{ next: number }>(
        'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM question WHERE round_id = ?',
        [roundId],
      );
      const question: Question = { id: uuid(), roundId, position: next, type: 'open', text: '', answer: '' };
      await db.batch([
        {
          sql: 'INSERT INTO question (id, round_id, position, type, text, answer) VALUES (?, ?, ?, ?, ?, ?)',
          bind: [question.id, roundId, question.position, question.type, question.text, question.answer],
        },
        touchQuizOfRound(roundId),
      ]);
      return question;
    },

    async updateQuestion(id: string, patch: QuestionPatch): Promise<void> {
      const set = setClause(patch, QUESTION_COLUMNS);
      if (!set.sql) return;
      await db.batch([{ sql: `UPDATE question SET ${set.sql} WHERE id = ?`, bind: [...set.values, id] }, touchQuizOfQuestion(id)]);
    },

    async deleteQuestion(id: string): Promise<void> {
      await db.batch([touchQuizOfQuestion(id), { sql: 'DELETE FROM question WHERE id = ?', bind: [id] }]);
    },
  };
}
