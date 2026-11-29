// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryDatabase } from '../storage/memoryDatabase';
import type { Database } from '../storage/types';
import { createQuizRepository, type QuizRepository } from './quizRepository';

let db: Database;
let repo: QuizRepository;
let n: number;
let clock: number;

beforeEach(async () => {
  n = 0;
  clock = Date.parse('2026-11-29T12:00:00Z');
  db = await createMemoryDatabase();
  repo = createQuizRepository(db, { uuid: () => `id-${++n}`, now: () => new Date((clock += 1000)) });
});

describe('QuizRepository', () => {
  it('legt ein Quiz an und lädt es mit leeren Runden', async () => {
    const quiz = await repo.create('Kneipenquiz');
    expect(await repo.get(quiz.id)).toEqual({ ...quiz, rounds: [] });
    expect(quiz).toMatchObject({ title: 'Kneipenquiz', intro: '', outro: null });
  });

  it('lädt Runden und Fragen in Reihenfolge', async () => {
    const quiz = await repo.create('Q');
    const r1 = await repo.addRound(quiz.id, 'Geografie');
    const r2 = await repo.addRound(quiz.id, 'Musik');
    const q1 = await repo.addQuestion(r1.id);
    const q2 = await repo.addQuestion(r1.id);
    const q3 = await repo.addQuestion(r2.id);

    const tree = await repo.get(quiz.id);
    expect(tree!.rounds.map((r) => [r.title, r.position])).toEqual([
      ['Geografie', 0],
      ['Musik', 1],
    ]);
    expect(tree!.rounds[0].questions.map((q) => [q.id, q.position, q.type])).toEqual([
      [q1.id, 0, 'open'],
      [q2.id, 1, 'open'],
    ]);
    expect(tree!.rounds[1].questions.map((q) => q.id)).toEqual([q3.id]);
  });

  it('aktualisiert nur erlaubte Felder', async () => {
    const quiz = await repo.create('Alt');
    await repo.updateQuiz(quiz.id, { title: 'Neu', intro: 'Hallo **alle**', outro: 'Tschüss' });
    expect(await repo.get(quiz.id)).toMatchObject({ title: 'Neu', intro: 'Hallo **alle**', outro: 'Tschüss' });

    await repo.updateQuiz(quiz.id, { outro: null });
    expect((await repo.get(quiz.id))!.outro).toBeNull();

    // unbekannte Felder werden ignoriert, nicht als Spaltenname verwendet
    await repo.updateQuiz(quiz.id, { 'title = 1; DROP TABLE quiz; --': 'x' } as never);
    expect((await repo.get(quiz.id))!.title).toBe('Neu');
  });

  it('bearbeitet Runden und Fragen', async () => {
    const quiz = await repo.create('Q');
    const round = await repo.addRound(quiz.id);
    const question = await repo.addQuestion(round.id);
    await repo.updateRound(round.id, { title: 'Runde A', intro: 'Regeln' });
    await repo.updateQuestion(question.id, { text: 'Hauptstadt von Frankreich?', answer: 'Paris' });

    const tree = await repo.get(quiz.id);
    expect(tree!.rounds[0]).toMatchObject({ title: 'Runde A', intro: 'Regeln' });
    expect(tree!.rounds[0].questions[0]).toMatchObject({ text: 'Hauptstadt von Frankreich?', answer: 'Paris' });
  });

  it('löscht Runden samt Fragen und Quiz samt allem', async () => {
    const quiz = await repo.create('Q');
    const r1 = await repo.addRound(quiz.id);
    const r2 = await repo.addRound(quiz.id);
    await repo.addQuestion(r1.id);
    await repo.addQuestion(r2.id);

    await repo.deleteRound(r1.id);
    const tree = await repo.get(quiz.id);
    expect(tree!.rounds.map((r) => r.id)).toEqual([r2.id]);
    expect(await db.query('SELECT COUNT(*) AS n FROM question')).toEqual([{ n: 1 }]);

    await repo.deleteQuiz(quiz.id);
    expect(await repo.get(quiz.id)).toBeUndefined();
    expect(await db.query('SELECT (SELECT COUNT(*) FROM round) + (SELECT COUNT(*) FROM question) AS n')).toEqual([{ n: 0 }]);
  });

  it('löscht einzelne Fragen; neue Fragen kommen ans Ende', async () => {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    const a = await repo.addQuestion(r.id);
    const b = await repo.addQuestion(r.id);
    await repo.deleteQuestion(a.id);
    const c = await repo.addQuestion(r.id);
    expect((await repo.get(quiz.id))!.rounds[0].questions.map((q) => q.id)).toEqual([b.id, c.id]);
  });

  it('listet Quiz mit Zählern, zuletzt geändertes zuerst', async () => {
    const a = await repo.create('A');
    const b = await repo.create('B');
    const r = await repo.addRound(a.id); // macht A zum zuletzt geänderten
    await repo.addQuestion(r.id);
    await repo.addQuestion(r.id);

    expect(await repo.list()).toEqual([
      expect.objectContaining({ id: a.id, title: 'A', roundCount: 1, questionCount: 2 }),
      expect.objectContaining({ id: b.id, title: 'B', roundCount: 0, questionCount: 0 }),
    ]);
  });

  it('jede Änderung an Runde oder Frage aktualisiert das Quiz-Datum', async () => {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    const q = await repo.addQuestion(r.id);
    const before = (await repo.get(quiz.id))!.updatedAt;
    await repo.updateQuestion(q.id, { answer: 'x' });
    const after = (await repo.get(quiz.id))!.updatedAt;
    expect(after > before).toBe(true);
  });
});
