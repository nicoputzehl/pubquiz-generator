import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuizEditor } from './QuizEditor';
import { renderWithStorage } from '../test/renderApp';
import { memoryStorage } from '../test/fakeStorage';

afterEach(() => vi.restoreAllMocks());

type Storage = Awaited<ReturnType<typeof memoryStorage>>;

async function setup(prepare?: (s: Storage, quizId: string) => Promise<void>) {
  const storage = await memoryStorage();
  const quiz = await storage.quizzes.create('Kneipenquiz');
  await prepare?.(storage, quiz.id);
  await renderWithStorage(<QuizEditor id={quiz.id} />, storage);
  await screen.findByLabelText('Titel des Quiz');
  return { storage, quiz, tree: () => storage.quizzes.get(quiz.id) };
}

describe('QuizEditor', () => {
  it('speichert Titel und Texte beim Verlassen des Feldes', async () => {
    const { tree } = await setup();
    const title = screen.getByLabelText('Titel des Quiz');
    await userEvent.clear(title);
    await userEvent.type(title, 'Weihnachtsquiz');
    await userEvent.type(screen.getByLabelText('Erklärung zum Quiz (optional)'), 'Viel **Spaß**');
    await userEvent.tab();

    await waitFor(async () => expect(await tree()).toMatchObject({ title: 'Weihnachtsquiz', intro: 'Viel **Spaß**' }));
  });

  it('speichert auch ohne Verlassen des Feldes kurz nach dem Tippen', async () => {
    const { tree } = await setup();
    await userEvent.type(screen.getByLabelText('Abschlusstext'), 'Prost!');
    await waitFor(async () => expect((await tree())!.outro).toBe('Prost!'), { timeout: 2000 });
  });

  it('leerer Abschlusstext bedeutet Standardtext', async () => {
    const { tree } = await setup();
    const outro = screen.getByLabelText('Abschlusstext');
    expect(outro).toHaveAttribute('placeholder', 'Danke fürs Mitspielen!');
    await userEvent.type(outro, 'x');
    await userEvent.tab();
    await waitFor(async () => expect((await tree())!.outro).toBe('x'));
    await userEvent.clear(outro);
    await userEvent.tab();
    await waitFor(async () => expect((await tree())!.outro).toBeNull());
  });

  it('legt Runden und offene Fragen an und speichert Frage und Antwort', async () => {
    const { tree } = await setup();
    expect(screen.getByRole('button', { name: 'Präsentieren ▶' })).toBeDisabled();
    expect(screen.getByText(/1 Problem – Präsentieren erst nach Behebung möglich/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '+ Runde' }));
    const round = await screen.findByRole('article', { name: 'Runde 1' });
    expect(within(round).getByLabelText('Name der Runde')).toHaveFocus();
    await userEvent.type(within(round).getByLabelText('Name der Runde'), 'Geografie');

    await userEvent.click(within(round).getByRole('button', { name: '+ Offene Frage' }));
    const question = await within(round).findByRole('listitem', { name: 'Frage 1' });
    expect(within(question).getByLabelText('Frage')).toHaveFocus();
    await userEvent.type(within(question).getByLabelText('Frage'), 'Hauptstadt von Frankreich?');
    await userEvent.type(within(question).getByLabelText('Antwort'), 'Paris');
    await userEvent.tab();

    await waitFor(async () => {
      const r = (await tree())!.rounds[0];
      expect(r.title).toBe('Geografie');
      expect(r.questions[0]).toMatchObject({ text: 'Hauptstadt von Frankreich?', answer: 'Paris', type: 'open' });
    });
    expect(screen.getByRole('link', { name: 'Präsentieren ▶' })).toBeInTheDocument();
  });

  it('löscht Fragen und Runden nach Bestätigung', async () => {
    const { tree } = await setup(async (s, quizId) => {
      const r = await s.quizzes.addRound(quizId, 'A');
      await s.quizzes.addQuestion(r.id);
      await s.quizzes.addQuestion(r.id);
    });
    const round = await screen.findByRole('article', { name: 'Runde 1' });

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await userEvent.click(within(within(round).getByRole('listitem', { name: 'Frage 1' })).getByRole('button', { name: 'Frage löschen' }));
    await waitFor(async () => expect((await tree())!.rounds[0].questions).toHaveLength(1));

    await userEvent.click(within(round).getByRole('button', { name: 'Runde löschen' }));
    await waitFor(async () => expect((await tree())!.rounds).toHaveLength(0));
  });

  it('meldet ein unbekanntes Quiz', async () => {
    await renderWithStorage(<QuizEditor id="gibts-nicht" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Dieses Quiz gibt es nicht (mehr).');
  });
});

describe('QuizEditor – Prüfung vor dem Präsentieren', () => {
  it('listet Probleme, aktualisiert sie beim Tippen und gibt Präsentieren frei, sobald alles passt', async () => {
    await setup(async (s, quizId) => {
      const r = await s.quizzes.addRound(quizId, 'A');
      await s.quizzes.addQuestion(r.id);
    });
    const summary = await screen.findByText(/2 Probleme – Präsentieren erst nach Behebung möglich/);
    await userEvent.click(summary); // <details> aufklappen
    expect(screen.getByRole('button', { name: 'Runde 1 · Frage 1 Fragetext fehlt.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Runde 1 · Frage 1 Antwort fehlt.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Präsentieren ▶' })).toBeDisabled();

    const question = screen.getByRole('listitem', { name: 'Frage 1' });
    await userEvent.type(within(question).getByLabelText('Frage'), 'Hauptstadt?');
    await userEvent.tab();
    expect(await screen.findByText(/1 Problem – Präsentieren/)).toBeInTheDocument();

    await userEvent.type(within(question).getByLabelText('Antwort'), 'Paris');
    await userEvent.tab();
    expect(await screen.findByRole('link', { name: 'Präsentieren ▶' })).toHaveAttribute('href', expect.stringContaining('/praesentieren/0'));
    expect(screen.queryByText(/Präsentieren erst nach Behebung/)).not.toBeInTheDocument();
  });

  it('Klick auf ein Problem springt zum Feld und fokussiert es', async () => {
    await setup(async (s, quizId) => {
      const r = await s.quizzes.addRound(quizId, 'A');
      const q = await s.quizzes.addQuestion(r.id, 'choice');
      await s.quizzes.updateQuestion(q.id, { text: 'Frage?' });
      await s.quizzes.updateOption(q.options[0].id, { text: 'a' });
    });
    await userEvent.click(await screen.findByText(/Probleme – Präsentieren/));
    await userEvent.click(screen.getByRole('button', { name: 'Runde 1 · Frage 1 Option b ist leer.' }));
    expect(screen.getByLabelText('Option b')).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Runde 1 · Frage 1 Keine richtige Option markiert.' }));
    expect(screen.getByRole('radio', { name: 'Option a ist richtig' })).toHaveFocus();
  });

  it('springt bei einer Runde ohne Fragen zur Runde', async () => {
    await setup(async (s, quizId) => {
      await s.quizzes.addRound(quizId);
    });
    await userEvent.click(await screen.findByText(/1 Problem – Präsentieren/));
    await userEvent.click(screen.getByRole('button', { name: 'Runde 1 Die Runde hat noch keine Fragen.' }));
    expect(screen.getByRole('article', { name: 'Runde 1' })).toHaveFocus();
  });
});

describe('QuizEditor – Frage duplizieren', () => {
  it('legt eine Kopie direkt hinter der Frage an und fokussiert sie', async () => {
    const { tree } = await setup(async (s, quizId) => {
      const r = await s.quizzes.addRound(quizId, 'A');
      const a = await s.quizzes.addQuestion(r.id);
      await s.quizzes.updateQuestion(a.id, { text: 'Erste', answer: '1' });
      const b = await s.quizzes.addQuestion(r.id);
      await s.quizzes.updateQuestion(b.id, { text: 'Zweite', answer: '2' });
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Frage 1 duplizieren' }));
    const copy = await screen.findByRole('listitem', { name: 'Frage 2' });
    await waitFor(() => expect(within(copy).getByLabelText('Frage')).toHaveValue('Erste'));
    expect(within(copy).getByLabelText('Frage')).toHaveFocus();
    expect((await tree())!.rounds[0].questions.map((q) => q.text)).toEqual(['Erste', 'Erste', 'Zweite']);
  });
});

describe('QuizEditor – Bildfrage', () => {
  const png = (name: string) => new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' });

  async function setupImage() {
    const ctx = await setup(async (s, quizId) => {
      await s.quizzes.addRound(quizId, 'A');
    });
    const round = await screen.findByRole('article', { name: 'Runde 1' });
    await userEvent.click(within(round).getByRole('button', { name: '+ Bildfrage' }));
    const question = await within(round).findByRole('listitem', { name: 'Frage 1' });
    const load = async () => (await ctx.tree())!.rounds[0].questions[0];
    const upload = async (...files: File[]) => {
      const user = userEvent.setup({ applyAccept: false });
      await user.upload(within(question).getByLabelText('+ Bilder hinzufügen'), files);
    };
    return { ...ctx, question, load, upload };
  }

  it('lädt Bilder hoch; ein Bild ohne Buchstaben, ab zwei mit a, b, …', async () => {
    const { question, load, upload, storage } = await setupImage();
    expect(within(question).getByText('Bildfrage')).toBeInTheDocument();
    expect(within(question).getByText('Noch keine Bilder.')).toBeInTheDocument();

    await upload(png('einstein.png'));
    expect(await within(question).findByLabelText('Antwort zum Bild')).toBeInTheDocument();

    await upload(png('curie.png'));
    expect(await within(question).findByLabelText('Antwort zu Bild b')).toBeInTheDocument();
    expect(within(question).getByLabelText('Antwort zu Bild a')).toBeInTheDocument();
    expect(within(question).getByRole('img', { name: 'Bild a' })).toHaveAttribute('src', expect.stringMatching(/^blob:/));

    const q = await load();
    expect(q.images).toHaveLength(2);
    expect((await storage.media.list()).map((m) => m.originalName)).toEqual(['einstein.png', 'curie.png']);
  });

  it('speichert die Antwort pro Bild', async () => {
    const { question, load, upload } = await setupImage();
    await upload(png('a.png'), png('b.png'));
    await userEvent.type(await within(question).findByLabelText('Antwort zu Bild a'), 'Einstein');
    await userEvent.type(within(question).getByLabelText('Antwort zu Bild b'), 'Curie');
    await userEvent.tab();
    await waitFor(async () => expect((await load()).images.map((i) => i.answer)).toEqual(['Einstein', 'Curie']));
  });

  it('lehnt falsche Formate ab und begrenzt auf 6 Bilder', async () => {
    const { question, load, upload, storage } = await setupImage();
    await upload(new File(['x'], 'notiz.txt', { type: 'text/plain' }), ...Array.from({ length: 7 }, (_, i) => png(`${i}.png`)));

    const alert = await within(question).findByRole('alert');
    expect(alert).toHaveTextContent('„notiz.txt“ ist kein unterstütztes Bildformat');
    expect(alert).toHaveTextContent('Höchstens 6 Bilder pro Frage');
    await waitFor(async () => expect((await load()).images).toHaveLength(6));
    expect(await storage.media.list()).toHaveLength(6); // nichts Überzähliges gespeichert
    expect(within(question).getByLabelText('+ Bilder hinzufügen')).toBeDisabled();
  });

  it('entfernt ein Bild samt Mediendatei', async () => {
    const { question, load, upload, storage } = await setupImage();
    await upload(png('a.png'), png('b.png'));
    await userEvent.click(await within(question).findByRole('button', { name: 'Bild a entfernen' }));
    await waitFor(async () => expect((await load()).images).toHaveLength(1));
    expect((await storage.media.list()).map((m) => m.originalName)).toEqual(['b.png']);
    // nur noch ein Bild → keine Buchstaben mehr
    expect(await within(question).findByLabelText('Antwort zum Bild')).toBeInTheDocument();
  });

  it('Löschen der Frage räumt die Bilder mit weg', async () => {
    const { question, upload, storage } = await setupImage();
    await upload(png('a.png'));
    await within(question).findByLabelText('Antwort zum Bild');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await userEvent.click(within(question).getByRole('button', { name: 'Frage löschen' }));
    await waitFor(async () => expect(await storage.media.list()).toEqual([]));
  });
});

describe('QuizEditor – Video- und Soundfrage', () => {
  const user = () => userEvent.setup({ applyAccept: false });

  async function setupMedia(type: 'video' | 'sound', prepare?: (s: Storage, roundId: string) => Promise<void>) {
    const ctx = await setup(async (s, quizId) => {
      const r = await s.quizzes.addRound(quizId, 'A');
      if (prepare) await prepare(s, r.id);
    });
    const round = await screen.findByRole('article', { name: 'Runde 1' });
    if (!prepare) await userEvent.click(within(round).getByRole('button', { name: type === 'video' ? '+ Videofrage' : '+ Soundfrage' }));
    const question = await within(round).findByRole('listitem', { name: 'Frage 1' });
    const load = async () => (await ctx.tree())!.rounds[0].questions[0];
    return { ...ctx, question, load };
  }

  it('Videofrage: Video auswählen, Vorschau, Antwort speichern', async () => {
    const { question, load, storage } = await setupMedia('video');
    expect(within(question).getByText('Videofrage')).toBeInTheDocument();
    expect(within(question).getByText('Noch kein Video.')).toBeInTheDocument();

    await user().upload(within(question).getByLabelText('Video auswählen'), new File(['vid'], 'clip.mp4', { type: 'video/mp4' }));
    expect(await within(question).findByLabelText('Vorschau Video')).toHaveAttribute('src', expect.stringMatching(/^blob:/));
    expect(within(question).getByTestId('media-info')).toHaveTextContent('clip.mp4 · 3 B');

    await userEvent.type(within(question).getByLabelText('Antwort'), 'Titanic');
    await userEvent.tab();
    await waitFor(async () => expect(await load()).toMatchObject({ answer: 'Titanic', mediaId: expect.any(String) }));
    expect((await storage.media.list()).map((m) => m.mime)).toEqual(['video/mp4']);
  });

  it('Soundfrage: erkennt Audio ohne MIME-Typ an der Endung; Ersetzen räumt die alte Datei weg', async () => {
    const { question, load, storage } = await setupMedia('sound');
    await user().upload(within(question).getByLabelText('Audiodatei auswählen'), new File(['a'], 'jingle.wav'));
    expect(await within(question).findByLabelText('Vorschau Audio')).toBeInTheDocument();
    expect((await storage.media.list()).map((m) => [m.originalName, m.mime])).toEqual([['jingle.wav', 'audio/wav']]);

    await user().upload(within(question).getByLabelText('Ersetzen'), new File(['bb'], 'song.mp3', { type: 'audio/mpeg' }));
    await waitFor(() => expect(within(question).getByTestId('media-info')).toHaveTextContent('song.mp3'));
    expect((await storage.media.list()).map((m) => m.originalName)).toEqual(['song.mp3']);
    expect((await load()).mediaId).toBe((await storage.media.list())[0].id);
  });

  it('Entfernen löscht Verweis und Datei', async () => {
    const { question, load, storage } = await setupMedia('sound');
    await user().upload(within(question).getByLabelText('Audiodatei auswählen'), new File(['a'], 'x.mp3', { type: 'audio/mpeg' }));
    await userEvent.click(await within(question).findByRole('button', { name: 'Entfernen' }));
    expect(await within(question).findByText('Noch keine Audiodatei.')).toBeInTheDocument();
    expect((await load()).mediaId).toBeNull();
    expect(await storage.media.list()).toEqual([]);
  });

  it('lehnt falsche Formate ab, ohne etwas zu speichern', async () => {
    const { question, storage } = await setupMedia('video');
    await user().upload(within(question).getByLabelText('Video auswählen'), new File(['m'], 'film.mov', { type: 'video/quicktime' }));
    expect(await within(question).findByRole('alert')).toHaveTextContent('„film.mov“ ist kein unterstütztes Videoformat (MP4 oder WebM).');
    expect(await storage.media.list()).toEqual([]);
  });

  it('warnt bei Dateien ab 200 MB', async () => {
    const { question } = await setupMedia('video', async (s, roundId) => {
      const q = await s.quizzes.addQuestion(roundId, 'video');
      // großes Medium nur als Metadaten (die Datei selbst wird hier nicht gelesen)
      await s.db.run('INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
        'big',
        'media/big',
        'video/mp4',
        300 * 1024 * 1024,
        'konzert.mp4',
        '2026-11-29T00:00:00Z',
      ]);
      await s.quizzes.setQuestionMedia(q.id, 'big');
    });
    expect(await within(question).findByText(/Große Datei \(300,0 MB\)/)).toBeInTheDocument();
  });
});

describe('QuizEditor – Multiple Choice', () => {
  async function setupChoice() {
    const ctx = await setup(async (s, quizId) => {
      await s.quizzes.addRound(quizId, 'A');
    });
    const round = await screen.findByRole('article', { name: 'Runde 1' });
    await userEvent.click(within(round).getByRole('button', { name: '+ Multiple Choice' }));
    const question = await within(round).findByRole('listitem', { name: 'Frage 1' });
    const load = async () => (await ctx.tree())!.rounds[0].questions[0];
    return { ...ctx, question, load };
  }

  it('legt eine MC-Frage mit 2 Optionen an, ohne Textantwort, mit Hinweis auf fehlende richtige Option', async () => {
    const { question } = await setupChoice();
    expect(within(question).getByText('Multiple Choice')).toBeInTheDocument();
    expect(within(question).getByLabelText('Option a')).toBeInTheDocument();
    expect(within(question).getByLabelText('Option b')).toBeInTheDocument();
    expect(within(question).queryByLabelText('Antwort')).not.toBeInTheDocument();
    expect(within(question).getByText('Noch keine richtige Option markiert.')).toBeInTheDocument();
  });

  it('speichert Optionstexte und die richtige Option', async () => {
    const { question, load } = await setupChoice();
    await userEvent.type(within(question).getByLabelText('Frage'), 'Hauptstadt von Frankreich?');
    await userEvent.type(within(question).getByLabelText('Option a'), 'Lyon');
    await userEvent.type(within(question).getByLabelText('Option b'), 'Paris');
    await userEvent.tab();
    await userEvent.click(within(question).getByRole('radio', { name: 'Option b ist richtig' }));

    await waitFor(async () => {
      const q = await load();
      expect(q.text).toBe('Hauptstadt von Frankreich?');
      expect(q.options.map((o) => [o.text, o.correct])).toEqual([
        ['Lyon', false],
        ['Paris', true],
      ]);
    });
    expect(within(question).getByRole('radio', { name: 'Option b ist richtig' })).toBeChecked();
    expect(within(question).queryByText('Noch keine richtige Option markiert.')).not.toBeInTheDocument();

    // Umentscheiden: nur eine bleibt richtig
    await userEvent.click(within(question).getByRole('radio', { name: 'Option a ist richtig' }));
    await waitFor(async () => expect((await load()).options.map((o) => o.correct)).toEqual([true, false]));
  });

  it('erlaubt 2 bis 6 Optionen', async () => {
    const { question, load } = await setupChoice();
    const add = within(question).getByRole('button', { name: '+ Option' });
    expect(within(question).getByRole('button', { name: 'Option a löschen' })).toBeDisabled();

    for (let i = 0; i < 4; i++) await userEvent.click(add);
    await waitFor(async () => expect((await load()).options).toHaveLength(6));
    expect(within(question).getByLabelText('Option f')).toHaveFocus();
    expect(add).toBeDisabled();

    await userEvent.click(within(question).getByRole('button', { name: 'Option c löschen' }));
    await waitFor(async () => expect((await load()).options).toHaveLength(5));
    expect(add).toBeEnabled();
  });
});
