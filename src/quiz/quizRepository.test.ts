// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryDatabase } from '../storage/memoryDatabase';
import type { Database } from '../storage/types';
import { createQuizRepository, type QuizRepository } from './quizRepository';
import { toQuizContent, type QuizContent } from './model';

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

describe('QuizRepository – Bildfrage', () => {
  async function imageQuestion() {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    const q = await repo.addQuestion(r.id, 'image');
    const load = async () => (await repo.get(quiz.id))!.rounds[0].questions[0];
    return { quiz, q, load };
  }
  // Minimales Medium direkt in der DB (Datei-Ablage ist hier egal)
  const media = async (id: string) =>
    db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      `media/${id}`,
      'image/png',
      1,
      `${id}.png`,
      '2026-11-29T00:00:00Z',
    ]);

  it('startet ohne Bilder und hängt Bilder in Reihenfolge an', async () => {
    const { q, load } = await imageQuestion();
    expect(q).toMatchObject({ type: 'image', images: [], options: [] });
    await media('m1');
    await media('m2');
    const a = await repo.addImage(q.id, 'm1');
    const b = await repo.addImage(q.id, 'm2');
    expect((await load()).images).toEqual([a, b]);
    expect([a.position, b.position]).toEqual([0, 1]);
  });

  it('speichert die Antwort pro Bild', async () => {
    const { q, load } = await imageQuestion();
    await media('m1');
    const img = await repo.addImage(q.id, 'm1');
    await repo.updateImage(img.id, { answer: 'Albert Einstein' });
    expect((await load()).images[0].answer).toBe('Albert Einstein');
  });

  it('erlaubt höchstens 6 Bilder', async () => {
    const { q } = await imageQuestion();
    for (let i = 0; i < 7; i++) await media(`m${i}`);
    for (let i = 0; i < 6; i++) await repo.addImage(q.id, `m${i}`);
    await expect(repo.addImage(q.id, 'm6')).rejects.toThrow('Höchstens 6 Bilder pro Frage möglich.');
  });

  it('verweigert unbekannte Medien (Fremdschlüssel)', async () => {
    const { q } = await imageQuestion();
    await expect(repo.addImage(q.id, 'gibts-nicht')).rejects.toThrow();
  });

  it('löscht Bilder einzeln und mit der Frage', async () => {
    const { q, load } = await imageQuestion();
    await media('m1');
    await media('m2');
    const a = await repo.addImage(q.id, 'm1');
    await repo.addImage(q.id, 'm2');
    await repo.deleteImage(a.id);
    expect((await load()).images.map((i) => i.mediaId)).toEqual(['m2']);
    await repo.deleteQuestion(q.id);
    expect(await db.query('SELECT COUNT(*) AS n FROM question_image')).toEqual([{ n: 0 }]);
  });
});

describe('QuizRepository – Umsortieren', () => {
  it('sortiert Runden, Fragen, Optionen und Bilder um', async () => {
    const quiz = await repo.create('Q');
    const r1 = await repo.addRound(quiz.id, 'A');
    const r2 = await repo.addRound(quiz.id, 'B');
    const q1 = await repo.addQuestion(r1.id);
    const q2 = await repo.addQuestion(r1.id);
    const mc = await repo.addQuestion(r1.id, 'choice');
    const extra = await repo.addOption(mc.id);

    await repo.reorderRounds(quiz.id, [r2.id, r1.id]);
    await repo.reorderQuestions(r1.id, [mc.id, q1.id, q2.id]);
    await repo.reorderOptions(mc.id, [extra.id, mc.options[1].id, mc.options[0].id]);

    const tree = (await repo.get(quiz.id))!;
    expect(tree.rounds.map((r) => r.title)).toEqual(['B', 'A']);
    expect(tree.rounds[1].questions.map((q) => q.id)).toEqual([mc.id, q1.id, q2.id]);
    expect(tree.rounds[1].questions[0].options.map((o) => o.id)).toEqual([extra.id, mc.options[1].id, mc.options[0].id]);
  });

  it('sortiert Bilder um', async () => {
    const quiz = await repo.create('Q');
    const q = await repo.addQuestion((await repo.addRound(quiz.id)).id, 'image');
    for (const id of ['m1', 'm2']) {
      await db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
        id,
        `media/${id}`,
        'image/png',
        1,
        id,
        'x',
      ]);
    }
    const a = await repo.addImage(q.id, 'm1');
    const b = await repo.addImage(q.id, 'm2');
    await repo.reorderImages(q.id, [b.id, a.id]);
    expect((await repo.get(quiz.id))!.rounds[0].questions[0].images.map((i) => i.mediaId)).toEqual(['m2', 'm1']);
  });

  it('lehnt Reihenfolgen ab, die nicht genau zu den gespeicherten Daten passen', async () => {
    const quiz = await repo.create('Q');
    const r1 = await repo.addRound(quiz.id);
    const r2 = await repo.addRound(quiz.id);
    const other = await repo.addRound((await repo.create('anderes')).id);
    for (const ids of [[r1.id], [r1.id, r2.id, r2.id], [r1.id, other.id], [r1.id, r2.id, 'neu']]) {
      await expect(repo.reorderRounds(quiz.id, ids)).rejects.toThrow('Reihenfolge passt nicht');
    }
    expect((await repo.get(quiz.id))!.rounds.map((r) => r.id)).toEqual([r1.id, r2.id]);
  });
});

describe('QuizRepository – Frage duplizieren', () => {
  it('kopiert eine Frage direkt hinter das Original', async () => {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    const a = await repo.addQuestion(r.id);
    const b = await repo.addQuestion(r.id);
    const c = await repo.addQuestion(r.id);
    await repo.updateQuestion(b.id, { text: 'Hauptstadt?', answer: 'Paris' });

    const copy = await repo.duplicateQuestion(b.id);
    const questions = (await repo.get(quiz.id))!.rounds[0].questions;
    expect(questions.map((q) => q.id)).toEqual([a.id, b.id, copy.id, c.id]);
    expect(questions[2]).toMatchObject({ text: 'Hauptstadt?', answer: 'Paris', type: 'open' });
    expect(copy.id).not.toBe(b.id);
  });

  it('kopiert MC-Optionen inklusive richtiger Markierung – unabhängig vom Original', async () => {
    const quiz = await repo.create('Q');
    const q = await repo.addQuestion((await repo.addRound(quiz.id)).id, 'choice');
    await repo.updateOption(q.options[0].id, { text: 'Lyon' });
    await repo.updateOption(q.options[1].id, { text: 'Paris' });
    await repo.setCorrectOption(q.options[1].id);

    const copy = await repo.duplicateQuestion(q.id);
    await repo.setCorrectOption(copy.options[0].id); // Kopie ändern
    const [orig, dup] = (await repo.get(quiz.id))!.rounds[0].questions;
    expect(orig.options.map((o) => [o.text, o.correct])).toEqual([
      ['Lyon', false],
      ['Paris', true],
    ]);
    expect(dup.options.map((o) => [o.text, o.correct])).toEqual([
      ['Lyon', true],
      ['Paris', false],
    ]);
  });

  it('Bild- und Medienfragen teilen sich die Mediendateien mit dem Original', async () => {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    await db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      'm1',
      'media/m1',
      'image/png',
      1,
      'a',
      'x',
    ]);
    await db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      'v1',
      'media/v1',
      'video/mp4',
      1,
      'v',
      'x',
    ]);
    const img = await repo.addQuestion(r.id, 'image');
    const pic = await repo.addImage(img.id, 'm1');
    await repo.updateImage(pic.id, { answer: 'Einstein' });
    const vid = await repo.addQuestion(r.id, 'video');
    await repo.setQuestionMedia(vid.id, 'v1');

    const imgCopy = await repo.duplicateQuestion(img.id);
    const vidCopy = await repo.duplicateQuestion(vid.id);
    expect(imgCopy.images).toEqual([expect.objectContaining({ mediaId: 'm1', answer: 'Einstein' })]);
    expect(vidCopy.mediaId).toBe('v1');

    // Original löschen → Medium wird von der Kopie weiter benutzt
    await repo.deleteQuestion(img.id);
    await repo.deleteQuestion(vid.id);
    const refs = await db.query('SELECT COUNT(*) AS n FROM media WHERE id IN (SELECT media_id FROM question_image UNION SELECT media_id FROM question WHERE media_id IS NOT NULL)');
    expect(refs).toEqual([{ n: 2 }]);
  });
});

describe('QuizRepository – Video- und Soundfrage', () => {
  const media = async (id: string) =>
    db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      `media/${id}`,
      'video/mp4',
      1,
      `${id}.mp4`,
      '2026-11-29T00:00:00Z',
    ]);

  it.each(['video', 'sound'] as const)('%s: startet ohne Medium, Medium setzen, ersetzen und entfernen', async (type) => {
    const quiz = await repo.create('Q');
    const q = await repo.addQuestion((await repo.addRound(quiz.id)).id, type);
    const load = async () => (await repo.get(quiz.id))!.rounds[0].questions[0];
    expect(q).toMatchObject({ type, mediaId: null });

    await media('m1');
    await media('m2');
    await repo.setQuestionMedia(q.id, 'm1');
    expect((await load()).mediaId).toBe('m1');
    await repo.setQuestionMedia(q.id, 'm2');
    expect((await load()).mediaId).toBe('m2');
    await repo.setQuestionMedia(q.id, null);
    expect((await load()).mediaId).toBeNull();
  });

  it('nur Video-/Soundfragen haben ein eigenes Medium', async () => {
    const quiz = await repo.create('Q');
    const q = await repo.addQuestion((await repo.addRound(quiz.id)).id, 'open');
    await media('m1');
    await expect(repo.setQuestionMedia(q.id, 'm1')).rejects.toThrow('Nur Video- und Soundfragen');
    expect(q.mediaId).toBeNull();
  });

  it('verweigert unbekannte Medien (Fremdschlüssel)', async () => {
    const quiz = await repo.create('Q');
    const q = await repo.addQuestion((await repo.addRound(quiz.id)).id, 'video');
    await expect(repo.setQuestionMedia(q.id, 'gibts-nicht')).rejects.toThrow();
  });
});

describe('QuizRepository – Multiple Choice', () => {
  async function choiceQuestion() {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    const q = await repo.addQuestion(r.id, 'choice');
    const load = async () => (await repo.get(quiz.id))!.rounds[0].questions[0];
    return { quiz, q, load };
  }

  it('legt eine MC-Frage mit 2 leeren Optionen an, keine davon richtig', async () => {
    const { q, load } = await choiceQuestion();
    expect(q.type).toBe('choice');
    expect(q.options).toHaveLength(2);
    expect(await load()).toEqual(q);
    expect((await load()).options.map((o) => [o.position, o.text, o.correct])).toEqual([
      [0, '', false],
      [1, '', false],
    ]);
  });

  it('offene Fragen haben keine Optionen', async () => {
    const quiz = await repo.create('Q');
    const r = await repo.addRound(quiz.id);
    expect((await repo.addQuestion(r.id)).options).toEqual([]);
  });

  it('fügt Optionen bis maximal 6 hinzu', async () => {
    const { q, load } = await choiceQuestion();
    for (let i = 0; i < 4; i++) await repo.addOption(q.id);
    expect((await load()).options.map((o) => o.position)).toEqual([0, 1, 2, 3, 4, 5]);
    await expect(repo.addOption(q.id)).rejects.toThrow('Höchstens 6 Antwortoptionen möglich.');
  });

  it('löscht Optionen, aber nie unter 2', async () => {
    const { q, load } = await choiceQuestion();
    const extra = await repo.addOption(q.id);
    await repo.deleteOption(q.options[0].id);
    expect((await load()).options.map((o) => o.id)).toEqual([q.options[1].id, extra.id]);
    await expect(repo.deleteOption(extra.id)).rejects.toThrow('Mindestens 2 Antwortoptionen nötig.');
  });

  it('genau eine Option ist richtig – neues Markieren entmarkiert die alte', async () => {
    const { q, load } = await choiceQuestion();
    const c = await repo.addOption(q.id);
    await repo.setCorrectOption(q.options[0].id);
    expect((await load()).options.map((o) => o.correct)).toEqual([true, false, false]);
    await repo.setCorrectOption(c.id);
    expect((await load()).options.map((o) => o.correct)).toEqual([false, false, true]);
  });

  it('richtig markieren betrifft nur die eigene Frage', async () => {
    const { quiz, q } = await choiceQuestion();
    const other = await repo.addQuestion(q.roundId, 'choice');
    await repo.setCorrectOption(other.options[0].id);
    await repo.setCorrectOption(q.options[1].id);
    const tree = (await repo.get(quiz.id))!;
    expect(tree.rounds[0].questions.map((x) => x.options.map((o) => o.correct))).toEqual([
      [false, true],
      [true, false],
    ]);
  });

  it('speichert Optionstexte und löscht Optionen mit der Frage', async () => {
    const { q, load } = await choiceQuestion();
    await repo.updateOption(q.options[0].id, { text: 'Paris' });
    await repo.updateOption(q.options[1].id, { text: 'Lyon' });
    expect((await load()).options.map((o) => o.text)).toEqual(['Paris', 'Lyon']);

    await repo.deleteQuestion(q.id);
    expect(await db.query('SELECT COUNT(*) AS n FROM question_option')).toEqual([{ n: 0 }]);
  });
});

describe('QuizRepository – Quiz aus Inhalt anlegen (Import)', () => {
  const insertMedia = (id: string) =>
    db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      `media/${id}`,
      'image/png',
      1,
      `${id}.png`,
      '2026-11-29T00:00:00Z',
    ]);

  const content: QuizContent = {
    title: 'Import',
    intro: 'Hallo',
    outro: null,
    rounds: [
      {
        title: 'R1',
        intro: '',
        questions: [
          { type: 'open', text: 'Wer?', answer: 'Ich', mediaId: null, options: [], images: [] },
          {
            type: 'choice',
            text: 'MC',
            answer: '',
            mediaId: null,
            options: [
              { text: 'a', correct: false },
              { text: 'b', correct: true },
            ],
            images: [],
          },
          {
            type: 'image',
            text: 'Bild',
            answer: '',
            mediaId: null,
            options: [],
            images: [
              { mediaId: 'm1', answer: 'x' },
              { mediaId: 'm1', answer: 'y' },
            ],
          },
          { type: 'video', text: 'Video', answer: 'v', mediaId: 'm2', options: [], images: [] },
        ],
      },
      { title: 'R2', intro: 'Leer', questions: [] },
    ],
  };

  it('legt alles mit neuen IDs und fortlaufenden Positionen an', async () => {
    await insertMedia('m1');
    await insertMedia('m2');
    const quiz = await repo.createFromContent(content);
    const tree = (await repo.get(quiz.id))!;

    expect(toQuizContent(tree)).toEqual(content);
    expect(tree.rounds.map((r) => r.position)).toEqual([0, 1]);
    expect(tree.rounds[0].questions.map((q) => q.position)).toEqual([0, 1, 2, 3]);
    expect(tree.rounds[0].questions[1].options.map((o) => o.position)).toEqual([0, 1]);
    const ids = [tree.id, ...tree.rounds.map((r) => r.id), ...tree.rounds.flatMap((r) => r.questions.map((q) => q.id))];
    expect(new Set(ids).size).toBe(ids.length);
    expect(tree.createdAt).toBe(tree.updatedAt);
  });

  it('legt jedes Mal eine eigene Kopie an', async () => {
    await insertMedia('m1');
    await insertMedia('m2');
    const a = await repo.createFromContent(content);
    const b = await repo.createFromContent(content);
    expect(a.id).not.toBe(b.id);
    expect(await repo.list()).toHaveLength(2);
  });

  it('legt nichts an, wenn ein Medium fehlt (eine Transaktion)', async () => {
    await insertMedia('m1');
    await expect(repo.createFromContent(content)).rejects.toThrow();
    expect(await repo.list()).toEqual([]);
    expect(await db.query('SELECT COUNT(*) AS n FROM question')).toEqual([{ n: 0 }]);
  });
});
