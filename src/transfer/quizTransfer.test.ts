// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { toQuizContent } from '../quiz/model';
import { LATEST_SCHEMA_VERSION } from '../storage/migrations';
import type { Storage } from '../storage/StorageProvider';
import { memoryStorage } from '../test/fakeStorage';
import { exportFileName, exportQuiz, importQuiz, ImportError, type ExportManifest } from './quizTransfer';
import { readZip, writeZip } from './zip';

let s: Storage;
beforeEach(async () => {
  s = await memoryStorage();
});

const file = (name: string, type: string, body = name) => new File([body], name, { type });
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

/** Quiz mit allen Fragetypen; ein Bild wird von einer duplizierten Frage mitbenutzt. */
async function seed() {
  const quiz = await s.quizzes.create('Kneipenquiz');
  await s.quizzes.updateQuiz(quiz.id, { intro: 'Willkommen', outro: 'Tschüss' });
  const r1 = await s.quizzes.addRound(quiz.id, 'Allgemein');
  await s.quizzes.updateRound(r1.id, { intro: '**Los**' });
  const open = await s.quizzes.addQuestion(r1.id);
  await s.quizzes.updateQuestion(open.id, { text: 'Hauptstadt?', answer: 'Berlin' });
  const mc = await s.quizzes.addQuestion(r1.id, 'choice');
  await s.quizzes.updateQuestion(mc.id, { text: 'Farbe?' });
  await s.quizzes.updateOption(mc.options[0].id, { text: 'Rot' });
  await s.quizzes.updateOption(mc.options[1].id, { text: 'Blau' });
  await s.quizzes.setCorrectOption(mc.options[1].id);

  const r2 = await s.quizzes.addRound(quiz.id, 'Medien');
  const img = await s.quizzes.addQuestion(r2.id, 'image');
  await s.quizzes.updateQuestion(img.id, { text: 'Wer ist das?' });
  const png = await s.media.add(file('a.png', 'image/png', 'PNG-DATEN'));
  const jpg = await s.media.add(file('b.jpg', 'image/jpeg', 'JPG-DATEN'));
  const i1 = await s.quizzes.addImage(img.id, png.id);
  await s.quizzes.updateImage(i1.id, { answer: 'Alice' });
  await s.quizzes.addImage(img.id, jpg.id);
  await s.quizzes.duplicateQuestion(img.id);
  const video = await s.quizzes.addQuestion(r2.id, 'video');
  const mp4 = await s.media.add(file('clip.mp4', 'video/mp4', 'MP4-DATEN'));
  await s.quizzes.setQuestionMedia(video.id, mp4.id);
  await s.quizzes.updateQuestion(video.id, { text: 'Film?', answer: 'Matrix' });
  const sound = await s.quizzes.addQuestion(r2.id, 'sound');
  await s.quizzes.updateQuestion(sound.id, { text: 'Lied?' }); // Entwurf ohne Medium und Antwort

  // ein unbenutztes Medium gehört nicht in den Export
  await s.media.add(file('unbenutzt.png', 'image/png'));
  return quiz.id;
}

async function manifestOf(zip: Blob): Promise<ExportManifest> {
  const entry = (await readZip(zip)).find((e) => e.name === 'quiz.json')!;
  return JSON.parse(new TextDecoder().decode(await bytes(await entry.blob())));
}

/** ZIP mit eigenem quiz.json (und optional Dateien) bauen. */
const zipWith = (json: unknown, files: Record<string, string> = {}) =>
  writeZip([
    { name: 'quiz.json', data: new Blob([JSON.stringify(json)]) },
    ...Object.entries(files).map(([name, body]) => ({ name, data: new Blob([body]) })),
  ]).then((b) => new File([b], 'x.zip', { type: 'application/zip' }));

describe('exportQuiz', () => {
  it('packt quiz.json mit Schema-Version und jedes benutzte Medium genau einmal', async () => {
    const id = await seed();
    const zip = await exportQuiz(s, id);
    const names = (await readZip(zip)).map((e) => e.name);
    const manifest = await manifestOf(zip);

    expect(names[0]).toBe('quiz.json');
    expect(manifest).toMatchObject({ format: 'pubquiz-generator', schemaVersion: LATEST_SCHEMA_VERSION });
    expect(manifest.media.map((m) => [m.originalName, m.mime])).toEqual([
      ['a.png', 'image/png'],
      ['b.jpg', 'image/jpeg'],
      ['clip.mp4', 'video/mp4'],
    ]);
    // Pfade relativ, Dateien liegen genau dort
    expect(names.slice(1)).toEqual(manifest.media.map((m) => m.path));
    expect(manifest.media.every((m) => /^media\/[\w-]+$/.test(m.path))).toBe(true);
    expect(manifest.quiz.rounds[1].questions[0].images.map((i) => i.media)).toEqual([manifest.media[0].path, manifest.media[1].path]);
  });

  it('schlägt den Quiznamen als Dateinamen vor', () => {
    expect(exportFileName('Kneipenquiz 11/2026: Teil "2"')).toBe('Kneipenquiz 11-2026- Teil -2-.zip');
    expect(exportFileName('   ')).toBe('Quiz.zip');
  });
});

describe('importQuiz', () => {
  it('legt eine inhaltsgleiche Kopie mit neuen IDs und eigenen Mediendateien an', async () => {
    const id = await seed();
    const original = (await s.quizzes.get(id))!;
    const zip = await exportQuiz(s, id);

    const copyId = await importQuiz(s, new File([zip], 'kneipenquiz.zip'));
    const copy = (await s.quizzes.get(copyId))!;
    expect(copyId).not.toBe(id);

    // gleicher Inhalt, nur die Medien-IDs sind neu
    const mediaIds = (c: ReturnType<typeof toQuizContent>) =>
      c.rounds.flatMap((r) => r.questions.flatMap((q) => [q.mediaId, ...q.images.map((i) => i.mediaId)])).filter(Boolean);
    const stripMedia = (c: ReturnType<typeof toQuizContent>) =>
      JSON.parse(JSON.stringify(c, (k, v) => (k === 'mediaId' ? (v ? 'M' : null) : v)));
    expect(stripMedia(toQuizContent(copy))).toEqual(stripMedia(toQuizContent(original)));
    const before = mediaIds(toQuizContent(original));
    const after = mediaIds(toQuizContent(copy));
    expect(after.every((m) => !before.includes(m))).toBe(true);
    // gemeinsam genutztes Bild bleibt gemeinsam genutzt
    expect(after[0]).toBe(after[2]);

    // Dateien und Metadaten sind kopiert
    const copiedVideo = copy.rounds[1].questions[2].mediaId!;
    expect(await s.media.get(copiedVideo)).toMatchObject({ mime: 'video/mp4', originalName: 'clip.mp4', size: 9 });
    expect(new TextDecoder().decode(await bytes(await s.media.file(copiedVideo)))).toBe('MP4-DATEN');

    // Original unverändert
    expect(await s.quizzes.get(id)).toEqual(original);
  });

  it('importiert dieselbe Datei mehrfach als getrennte Quiz', async () => {
    const id = await seed();
    const zip = new File([await exportQuiz(s, id)], 'q.zip');
    await importQuiz(s, zip);
    await importQuiz(s, zip);
    expect((await s.quizzes.list()).map((q) => q.title)).toEqual(['Kneipenquiz', 'Kneipenquiz', 'Kneipenquiz']);
  });

  async function expectRejected(f: File, code: ImportError['code']) {
    const quizzesBefore = await s.quizzes.list();
    const mediaBefore = await s.media.list();
    const err = await importQuiz(s, f).catch((e) => e);
    expect(err).toBeInstanceOf(ImportError);
    expect(err.code).toBe(code);
    // keine Reste
    expect(await s.quizzes.list()).toEqual(quizzesBefore);
    expect(await s.media.list()).toEqual(mediaBefore);
  }

  const valid = (): ExportManifest => ({
    format: 'pubquiz-generator',
    schemaVersion: LATEST_SCHEMA_VERSION,
    exportedAt: '2026-11-29T12:00:00Z',
    quiz: {
      title: 'Q',
      intro: '',
      outro: null,
      rounds: [
        {
          title: 'R',
          intro: '',
          questions: [{ type: 'image', text: '', answer: '', media: null, options: [], images: [{ media: 'media/1', answer: '' }] }],
        },
      ],
    },
    media: [{ path: 'media/1', mime: 'image/png', originalName: 'a.png' }],
  });

  it('akzeptiert ein gültiges Minimal-Manifest', async () => {
    const id = await importQuiz(s, await zipWith(valid(), { 'media/1': 'png' }));
    expect((await s.quizzes.get(id))!.rounds[0].questions[0].images).toHaveLength(1);
  });

  it('lehnt Dateien ab, die keine ZIP-Datei sind', async () => {
    await expectRejected(file('quiz.zip', 'application/zip', 'Hallo'), 'not-zip');
  });

  it('lehnt ZIP-Dateien ohne Quiz-Export ab', async () => {
    const other = new File([await writeZip([{ name: 'foto.jpg', data: new Blob(['x']) }])], 'x.zip');
    await expectRejected(other, 'not-export');
    await expectRejected(await zipWith({ format: 'etwas-anderes' }), 'not-export');
    const broken = new File([await writeZip([{ name: 'quiz.json', data: new Blob(['{kaputt']) }])], 'x.zip');
    await expectRejected(broken, 'not-export');
  });

  it('lehnt Exporte aus einer neueren App-Version ab', async () => {
    await expectRejected(await zipWith({ ...valid(), schemaVersion: LATEST_SCHEMA_VERSION + 1 }, { 'media/1': 'png' }), 'newer-version');
  });

  it('lehnt beschädigte Exporte ab, ohne etwas anzulegen', async () => {
    await seed();
    // Mediendatei fehlt im ZIP
    await expectRejected(await zipWith(valid()), 'invalid');
    // Verweis auf ein Medium, das nicht im Manifest steht
    const unknownRef = valid();
    unknownRef.quiz.rounds[0].questions[0].images[0].media = 'media/2';
    await expectRejected(await zipWith(unknownRef, { 'media/1': 'png' }), 'invalid');
    // falsches Format für die Frage (Video als Bild)
    const wrongKind = valid();
    wrongKind.media[0].mime = 'video/mp4';
    wrongKind.media[0].originalName = 'a.mp4';
    await expectRejected(await zipWith(wrongKind, { 'media/1': 'mp4' }), 'invalid');
    // unbekannter Fragetyp
    const unknownType = valid();
    (unknownType.quiz.rounds[0].questions[0] as { type: string }).type = 'raten';
    await expectRejected(await zipWith(unknownType, { 'media/1': 'png' }), 'invalid');
    // MC mit 7 Optionen bzw. zwei richtigen
    const mc = (options: { text: string; correct: boolean }[]) => {
      const m = valid();
      m.quiz.rounds[0].questions = [{ type: 'choice', text: '', answer: '', media: null, options, images: [] }];
      return m;
    };
    const opt = (correct = false) => ({ text: 'x', correct });
    await expectRejected(await zipWith(mc(Array.from({ length: 7 }, () => opt())), { 'media/1': 'png' }), 'invalid');
    await expectRejected(await zipWith(mc([opt(true), opt(true)]), { 'media/1': 'png' }), 'invalid');
    // falscher Feldtyp
    const badField = valid() as unknown as { quiz: { title: unknown } };
    badField.quiz.title = 42;
    await expectRejected(await zipWith(badField, { 'media/1': 'png' }), 'invalid');
  });
});
