import type { Database, SqlValue, Statement } from '../storage/types';
import {
  isMediaQuestion,
  MAX_IMAGES,
  MAX_OPTIONS,
  MIN_OPTIONS,
  type ChoiceOption,
  type ImagePatch,
  type QuestionImage,
  type OptionPatch,
  type Question,
  type QuestionPatch,
  type QuestionType,
  type Quiz,
  type QuizContent,
  type QuizPatch,
  type QuizSummary,
  type QuizTree,
  type Round,
  type RoundPatch,
} from './model';

type QuizRow = { id: string; title: string; intro: string; outro: string | null; created_at: string; updated_at: string };
type RoundRow = { id: string; quiz_id: string; position: number; title: string; intro: string };
type QuestionRow = {
  id: string;
  round_id: string;
  position: number;
  type: string;
  text: string;
  answer: string;
  media_id: string | null;
};
type OptionRow = { id: string; question_id: string; position: number; text: string; is_correct: number };
type ImageRow = { id: string; question_id: string; position: number; media_id: string; answer: string };

const toImage = (r: ImageRow): QuestionImage => ({
  id: r.id,
  questionId: r.question_id,
  position: r.position,
  mediaId: r.media_id,
  answer: r.answer,
});

/** Verstoß gegen eine Regel aus der Spec (z. B. mehr als 6 Optionen). */
export class QuizRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuizRuleError';
  }
}

const toOption = (r: OptionRow): ChoiceOption => ({
  id: r.id,
  questionId: r.question_id,
  position: r.position,
  text: r.text,
  correct: r.is_correct === 1,
});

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
  mediaId: r.media_id ?? null,
  options: [],
  images: [],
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
const OPTION_COLUMNS: Record<keyof OptionPatch, string> = { text: 'text' };
const IMAGE_COLUMNS: Record<keyof ImagePatch, string> = { answer: 'answer' };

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
  const touchQuizOfOption = (optionId: string): Statement => ({
    sql: `UPDATE quiz SET updated_at = ? WHERE id =
            (SELECT r.quiz_id FROM round r
               JOIN question q ON q.round_id = r.id
               JOIN question_option o ON o.question_id = q.id
             WHERE o.id = ?)`,
    bind: [now(), optionId],
  });

  const touchQuizOfImage = (imageId: string): Statement => ({
    sql: `UPDATE quiz SET updated_at = ? WHERE id =
            (SELECT r.quiz_id FROM round r
               JOIN question q ON q.round_id = r.id
               JOIN question_image i ON i.question_id = q.id
             WHERE i.id = ?)`,
    bind: [now(), imageId],
  });

  const insertOption = (questionId: string, position: number): { option: ChoiceOption; stmt: Statement } => {
    const option: ChoiceOption = { id: uuid(), questionId, position, text: '', correct: false };
    return {
      option,
      stmt: {
        sql: 'INSERT INTO question_option (id, question_id, position, text, is_correct) VALUES (?, ?, ?, ?, 0)',
        bind: [option.id, questionId, position, ''],
      },
    };
  };

  /**
   * Setzt die Reihenfolge der Kinder eines Elternteils. `orderedIds` muss genau die
   * vorhandenen Kinder enthalten – sonst wäre ein gleichzeitiges Löschen/Anlegen verloren.
   */
  async function reorder(
    table: 'round' | 'question' | 'question_option' | 'question_image',
    parentColumn: string,
    parentId: string,
    orderedIds: string[],
    touch: Statement,
  ) {
    const current = (await db.query<{ id: string }>(`SELECT id FROM ${table} WHERE ${parentColumn} = ?`, [parentId])).map((r) => r.id);
    const same = current.length === orderedIds.length && new Set(orderedIds).size === orderedIds.length && orderedIds.every((id) => current.includes(id));
    if (!same) throw new QuizRuleError('Die Reihenfolge passt nicht mehr zu den gespeicherten Daten. Bitte neu laden.');
    await db.batch([
      ...orderedIds.map((id, position) => ({ sql: `UPDATE ${table} SET position = ? WHERE id = ?`, bind: [position, id] })),
      touch,
    ]);
  }

  const optionCount = async (questionId: string) =>
    (await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM question_option WHERE question_id = ?', [questionId]))[0].n;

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

    /**
     * Legt ein komplettes Quiz in einer Transaktion an – immer mit neuen IDs (Import, SPEC §2).
     * Die Medien müssen schon existieren; fehlt eines, wird nichts angelegt.
     * Regeln wie „genau eine richtige Option“ prüft der Aufrufer (Entwürfe dürfen unvollständig sein).
     */
    async createFromContent(content: QuizContent): Promise<Quiz> {
      const ts = now();
      const quiz: Quiz = { id: uuid(), title: content.title, intro: content.intro, outro: content.outro, createdAt: ts, updatedAt: ts };
      const stmts: Statement[] = [
        {
          sql: 'INSERT INTO quiz (id, title, intro, outro, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          bind: [quiz.id, quiz.title, quiz.intro, quiz.outro, ts, ts],
        },
      ];
      content.rounds.forEach((r, ri) => {
        const roundId = uuid();
        stmts.push({
          sql: 'INSERT INTO round (id, quiz_id, position, title, intro) VALUES (?, ?, ?, ?, ?)',
          bind: [roundId, quiz.id, ri, r.title, r.intro],
        });
        r.questions.forEach((q, qi) => {
          const questionId = uuid();
          stmts.push({
            sql: 'INSERT INTO question (id, round_id, position, type, text, answer, media_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            bind: [questionId, roundId, qi, q.type, q.text, q.answer, q.mediaId],
          });
          q.options.forEach((o, oi) =>
            stmts.push({
              sql: 'INSERT INTO question_option (id, question_id, position, text, is_correct) VALUES (?, ?, ?, ?, ?)',
              bind: [uuid(), questionId, oi, o.text, o.correct ? 1 : 0],
            }),
          );
          q.images.forEach((img, ii) =>
            stmts.push({
              sql: 'INSERT INTO question_image (id, question_id, position, media_id, answer) VALUES (?, ?, ?, ?, ?)',
              bind: [uuid(), questionId, ii, img.mediaId, img.answer],
            }),
          );
        });
      });
      await db.batch(stmts);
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
      const options = (
        await db.query<OptionRow>(
          `SELECT o.* FROM question_option o
             JOIN question q ON o.question_id = q.id
             JOIN round r ON q.round_id = r.id
           WHERE r.quiz_id = ? ORDER BY o.position, o.id`,
          [id],
        )
      ).map(toOption);
      const images = (
        await db.query<ImageRow>(
          `SELECT i.* FROM question_image i
             JOIN question q ON i.question_id = q.id
             JOIN round r ON q.round_id = r.id
           WHERE r.quiz_id = ? ORDER BY i.position, i.id`,
          [id],
        )
      ).map(toImage);
      for (const q of questions) {
        q.options = options.filter((o) => o.questionId === q.id);
        q.images = images.filter((i) => i.questionId === q.id);
      }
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

    /** Legt eine Frage an. Multiple Choice startet mit der Mindestzahl leerer Optionen. */
    async addQuestion(roundId: string, type: QuestionType = 'open'): Promise<Question> {
      const [{ next }] = await db.query<{ next: number }>(
        'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM question WHERE round_id = ?',
        [roundId],
      );
      const question: Question = {
        id: uuid(),
        roundId,
        position: next,
        type,
        text: '',
        answer: '',
        mediaId: null,
        options: [],
        images: [],
      };
      const optionInserts = type === 'choice' ? Array.from({ length: MIN_OPTIONS }, (_, i) => insertOption(question.id, i)) : [];
      question.options = optionInserts.map((o) => o.option);
      await db.batch([
        {
          sql: 'INSERT INTO question (id, round_id, position, type, text, answer) VALUES (?, ?, ?, ?, ?, ?)',
          bind: [question.id, roundId, question.position, question.type, question.text, question.answer],
        },
        ...optionInserts.map((o) => o.stmt),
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

    /**
     * Setzt (oder entfernt mit `null`) das Medium einer Video-/Soundfrage.
     * Ein ersetztes Medium räumt MediaRepository.removeUnreferenced() weg.
     */
    async setQuestionMedia(questionId: string, mediaId: string | null): Promise<void> {
      const [row] = await db.query<{ type: string }>('SELECT type FROM question WHERE id = ?', [questionId]);
      if (!row) return;
      if (!isMediaQuestion(row.type as QuestionType)) {
        throw new QuizRuleError('Nur Video- und Soundfragen haben ein eigenes Medium.');
      }
      await db.batch([
        { sql: 'UPDATE question SET media_id = ? WHERE id = ?', bind: [mediaId, questionId] },
        touchQuizOfQuestion(questionId),
      ]);
    },

    reorderRounds: (quizId: string, orderedIds: string[]) => reorder('round', 'quiz_id', quizId, orderedIds, touchQuiz(quizId)),
    reorderQuestions: (roundId: string, orderedIds: string[]) =>
      reorder('question', 'round_id', roundId, orderedIds, touchQuizOfRound(roundId)),
    reorderOptions: (questionId: string, orderedIds: string[]) =>
      reorder('question_option', 'question_id', questionId, orderedIds, touchQuizOfQuestion(questionId)),
    reorderImages: (questionId: string, orderedIds: string[]) =>
      reorder('question_image', 'question_id', questionId, orderedIds, touchQuizOfQuestion(questionId)),

    /**
     * Kopiert eine Frage samt Optionen, Bildern und Medium-Verweis direkt hinter das Original.
     * Medien werden nicht kopiert, sondern gemeinsam benutzt (aufgeräumt erst, wenn niemand sie mehr nutzt).
     */
    async duplicateQuestion(id: string): Promise<Question> {
      const [src] = await db.query<QuestionRow>('SELECT * FROM question WHERE id = ?', [id]);
      if (!src) throw new QuizRuleError('Frage nicht gefunden.');
      const options = (await db.query<OptionRow>('SELECT * FROM question_option WHERE question_id = ? ORDER BY position, id', [id])).map(toOption);
      const images = (await db.query<ImageRow>('SELECT * FROM question_image WHERE question_id = ? ORDER BY position, id', [id])).map(toImage);

      const copy: Question = { ...toQuestion(src), id: uuid(), position: src.position + 1 };
      copy.options = options.map((o, i) => ({ ...o, id: uuid(), questionId: copy.id, position: i }));
      copy.images = images.map((img, i) => ({ ...img, id: uuid(), questionId: copy.id, position: i }));

      await db.batch([
        // Platz direkt hinter dem Original schaffen
        { sql: 'UPDATE question SET position = position + 1 WHERE round_id = ? AND position > ?', bind: [src.round_id, src.position] },
        {
          sql: 'INSERT INTO question (id, round_id, position, type, text, answer, media_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
          bind: [copy.id, src.round_id, copy.position, src.type, src.text, src.answer, src.media_id],
        },
        ...copy.options.map((o) => ({
          sql: 'INSERT INTO question_option (id, question_id, position, text, is_correct) VALUES (?, ?, ?, ?, ?)',
          bind: [o.id, copy.id, o.position, o.text, o.correct ? 1 : 0],
        })),
        ...copy.images.map((img) => ({
          sql: 'INSERT INTO question_image (id, question_id, position, media_id, answer) VALUES (?, ?, ?, ?, ?)',
          bind: [img.id, copy.id, img.position, img.mediaId, img.answer],
        })),
        touchQuizOfRound(src.round_id),
      ]);
      return copy;
    },

    /** Hängt eine leere Option an. Höchstens {@link MAX_OPTIONS}. */
    async addOption(questionId: string): Promise<ChoiceOption> {
      if ((await optionCount(questionId)) >= MAX_OPTIONS) {
        throw new QuizRuleError(`Höchstens ${MAX_OPTIONS} Antwortoptionen möglich.`);
      }
      const [{ next }] = await db.query<{ next: number }>(
        'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM question_option WHERE question_id = ?',
        [questionId],
      );
      const { option, stmt } = insertOption(questionId, next);
      await db.batch([stmt, touchQuizOfQuestion(questionId)]);
      return option;
    },

    async updateOption(id: string, patch: OptionPatch): Promise<void> {
      const set = setClause(patch, OPTION_COLUMNS);
      if (!set.sql) return;
      await db.batch([{ sql: `UPDATE question_option SET ${set.sql} WHERE id = ?`, bind: [...set.values, id] }, touchQuizOfOption(id)]);
    },

    /** Markiert genau diese Option als richtig – alle anderen der Frage werden falsch (eine Transaktion). */
    async setCorrectOption(optionId: string): Promise<void> {
      await db.batch([
        {
          sql: `UPDATE question_option SET is_correct = (id = ?)
                WHERE question_id = (SELECT question_id FROM question_option WHERE id = ?)`,
          bind: [optionId, optionId],
        },
        touchQuizOfOption(optionId),
      ]);
    },

    /**
     * Hängt ein bereits gespeichertes Medium als Bild an. Höchstens {@link MAX_IMAGES}.
     * Das Medium wird vorher über MediaRepository.add angelegt.
     */
    async addImage(questionId: string, mediaId: string): Promise<QuestionImage> {
      const [{ n, next }] = await db.query<{ n: number; next: number }>(
        'SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) + 1 AS next FROM question_image WHERE question_id = ?',
        [questionId],
      );
      if (n >= MAX_IMAGES) throw new QuizRuleError(`Höchstens ${MAX_IMAGES} Bilder pro Frage möglich.`);
      const image: QuestionImage = { id: uuid(), questionId, position: next, mediaId, answer: '' };
      await db.batch([
        {
          sql: 'INSERT INTO question_image (id, question_id, position, media_id, answer) VALUES (?, ?, ?, ?, ?)',
          bind: [image.id, questionId, image.position, mediaId, ''],
        },
        touchQuizOfQuestion(questionId),
      ]);
      return image;
    },

    async updateImage(id: string, patch: ImagePatch): Promise<void> {
      const set = setClause(patch, IMAGE_COLUMNS);
      if (!set.sql) return;
      await db.batch([{ sql: `UPDATE question_image SET ${set.sql} WHERE id = ?`, bind: [...set.values, id] }, touchQuizOfImage(id)]);
    },

    /** Entfernt das Bild aus der Frage. Die Mediendatei räumt MediaRepository.removeUnreferenced() weg. */
    async deleteImage(id: string): Promise<void> {
      await db.batch([touchQuizOfImage(id), { sql: 'DELETE FROM question_image WHERE id = ?', bind: [id] }]);
    },

    /** Entfernt eine Option. Mindestens {@link MIN_OPTIONS} bleiben erhalten. */
    async deleteOption(id: string): Promise<void> {
      const [row] = await db.query<{ question_id: string }>('SELECT question_id FROM question_option WHERE id = ?', [id]);
      if (!row) return;
      if ((await optionCount(row.question_id)) <= MIN_OPTIONS) {
        throw new QuizRuleError(`Mindestens ${MIN_OPTIONS} Antwortoptionen nötig.`);
      }
      await db.batch([touchQuizOfOption(id), { sql: 'DELETE FROM question_option WHERE id = ?', bind: [id] }]);
    },
  };
}
