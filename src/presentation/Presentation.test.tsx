import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { memoryStorage } from '../test/fakeStorage';
import { setHash } from '../test/renderApp';
import type { Storage } from '../storage/StorageProvider';

const update = vi.hoisted(() => ({ updateAvailable: true }));
vi.mock('../pwa/useAppUpdate', () => ({
  useAppUpdate: () => ({ updateAvailable: update.updateAvailable, applyUpdate: vi.fn(), dismiss: vi.fn() }),
}));
const { App } = await import('../App');

let storage: Storage;
let quizId: string;

beforeEach(async () => {
  storage = await memoryStorage();
  const quiz = await storage.quizzes.create('Kneipenquiz');
  quizId = quiz.id;
  await storage.quizzes.updateQuiz(quiz.id, { intro: 'Viel **Spaß**!' });
  const r = await storage.quizzes.addRound(quiz.id, 'Geografie');
  const q1 = await storage.quizzes.addQuestion(r.id);
  await storage.quizzes.updateQuestion(q1.id, { text: 'Hauptstadt von Frankreich?', answer: 'Paris' });
  const q2 = await storage.quizzes.addQuestion(r.id);
  await storage.quizzes.updateQuestion(q2.id, { text: 'Längster Fluss?', answer: 'Nil' });
});

async function present(step = 0) {
  setHash(`#/quiz/${quizId}/praesentieren/${step}`);
  render(<App openStorage={async () => storage} />);
  return screen.findByRole('region', { name: 'Präsentation' });
}

const stage = () => screen.getByRole('region', { name: 'Präsentation' });
const stepInUrl = () => Number(window.location.hash.split('/').at(-1));

describe('Präsentation', () => {
  it('läuft per Tastatur durch den kompletten Ablauf inklusive Auflösung', async () => {
    await present();
    const seen: string[] = [];
    const snap = () => seen.push(stage().textContent!.replace(/\s+/g, ' ').trim());

    snap();
    for (let i = 0; i < 9; i++) {
      await userEvent.keyboard('{ArrowRight}');
      snap();
    }

    expect(seen).toEqual([
      'Kneipenquiz',
      'ErklärungViel Spaß!',
      'Runde 1Geografie',
      'Runde 1 · Frage 1/2Hauptstadt von Frankreich?',
      'Runde 1 · Frage 2/2Längster Fluss?',
      'AuflösungAuflösung Runde 1',
      'Runde 1 · Frage 1/2Hauptstadt von Frankreich?',
      'Runde 1 · Frage 1/2Hauptstadt von Frankreich?AntwortParis',
      'Runde 1 · Frage 2/2Längster Fluss?',
      'Runde 1 · Frage 2/2Längster Fluss?AntwortNil',
    ]);

    await userEvent.keyboard('{ArrowRight}');
    expect(stage()).toHaveTextContent('Danke fürs Mitspielen!');
    // am Ende bleibt es beim Abschluss
    await userEvent.keyboard('{ArrowRight}');
    expect(stage()).toHaveTextContent('Danke fürs Mitspielen!');
    expect(stepInUrl()).toBe(10);
  });

  it('geht zurück, auch aus der Auflösung, und unterstützt Clicker-Tasten', async () => {
    await present(7); // Frage 1 mit Antwort
    expect(screen.getByTestId('answer')).toHaveTextContent('Paris');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.queryByTestId('answer')).not.toBeInTheDocument();
    await userEvent.keyboard('{PageUp}');
    expect(stage()).toHaveTextContent('Auflösung Runde 1');
    await userEvent.keyboard('{PageDown}');
    await userEvent.keyboard('{PageDown}');
    expect(screen.getByTestId('answer')).toHaveTextContent('Paris');
  });

  it('Klick auf die Bühne geht weiter', async () => {
    await present();
    await userEvent.click(stage());
    expect(stage()).toHaveTextContent('Viel Spaß!');
    expect(stepInUrl()).toBe(1);
  });

  it('startet an der Position aus der URL und korrigiert ungültige Positionen', async () => {
    await present(999);
    expect(stage()).toHaveTextContent('Danke fürs Mitspielen!');
    await waitFor(() => expect(stepInUrl()).toBe(10));
  });

  it('Sprungliste: öffnen mit Esc oder G, springen, schließen', async () => {
    await present();
    await userEvent.keyboard('{Escape}');
    const dialog = screen.getByRole('dialog', { name: 'Springen zu …' });
    const items = within(dialog).getAllByRole('button').map((b) => b.textContent);
    expect(items).toEqual(
      expect.arrayContaining(['Kneipenquiz', 'Runde 1: Geografie', 'Frage 1/2', 'Auflösung Runde 1', 'Auflösung Frage 2/2', 'Abschluss']),
    );
    // aktuelle Folie ist markiert
    expect(within(dialog).getByRole('button', { name: 'Kneipenquiz' })).toHaveAttribute('aria-current', 'step');

    // Pfeiltasten navigieren nicht, solange die Liste offen ist
    await userEvent.keyboard('{ArrowRight}');
    expect(stepInUrl()).toBe(0);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Auflösung Frage 2/2' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(stage()).toHaveTextContent('Längster Fluss?');
    expect(screen.queryByTestId('answer')).not.toBeInTheDocument();

    await userEvent.keyboard('g');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('„Präsentation beenden“ führt zurück in den Editor', async () => {
    await present(3);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Präsentation beenden' }));
    await waitFor(() => expect(window.location.hash).toBe(`#/quiz/${quizId}`));
    expect(await screen.findByLabelText('Titel des Quiz')).toBeInTheDocument();
  });

  it('zeigt keinen Update-Hinweis während der Präsentation', async () => {
    update.updateAvailable = true;
    await present();
    expect(screen.queryByText('Neue Version verfügbar.')).not.toBeInTheDocument();
  });

  it('zeigt einen eigenen Abschlusstext als Markdown', async () => {
    await storage.quizzes.updateQuiz(quizId, { outro: '**Prost!**' });
    await present(999);
    expect(within(stage()).getByText('Prost!').tagName).toBe('STRONG');
  });
});

describe('Präsentation – Video- und Soundfrage', () => {
  async function mediaQuiz(type: 'video' | 'sound', withMedia = true) {
    storage = await memoryStorage();
    const quiz = await storage.quizzes.create('Medien');
    quizId = quiz.id;
    const r = await storage.quizzes.addRound(quiz.id);
    const q = await storage.quizzes.addQuestion(r.id, type);
    await storage.quizzes.updateQuestion(q.id, { text: 'Aus welchem Film?', answer: 'Titanic' });
    if (withMedia) {
      const m = await storage.media.add(new File(['x'], 'clip', { type: type === 'video' ? 'video/mp4' : 'audio/mpeg' }));
      await storage.quizzes.setQuestionMedia(q.id, m.id);
    }
  }
  const player = () => within(stage()).getByRole('button', { name: /^(Video|Audio):/ });
  const mediaEl = () => stage().querySelector<HTMLMediaElement>('video, audio')!;

  it.each(['video', 'sound'] as const)('%s: startet nicht von selbst; Leertaste spielt/pausiert statt weiterzuschalten', async (type) => {
    await mediaQuiz(type);
    await present(2);
    await waitFor(() => expect(mediaEl()).toHaveAttribute('src', expect.stringMatching(/^blob:/)));
    expect(mediaEl().paused).toBe(true);
    expect(player()).toHaveAccessibleName(type === 'video' ? 'Video: Abspielen' : 'Audio: Abspielen');

    await userEvent.keyboard(' ');
    expect(mediaEl().paused).toBe(false);
    expect(player()).toHaveAttribute('data-state', 'playing');
    expect(stepInUrl()).toBe(2); // nicht weitergeschaltet

    await userEvent.keyboard('p');
    expect(mediaEl().paused).toBe(true);
    expect(player()).toHaveAttribute('data-state', 'paused');
  });

  it('Klick auf den Player spielt ab, schaltet aber nicht weiter; R spielt von vorn', async () => {
    await mediaQuiz('video');
    await present(2);
    await waitFor(() => expect(mediaEl()).toHaveAttribute('src'));
    await userEvent.click(player());
    expect(mediaEl().paused).toBe(false);
    expect(stepInUrl()).toBe(2);

    mediaEl().currentTime = 12;
    mediaEl().pause();
    await userEvent.keyboard('r');
    expect(mediaEl().currentTime).toBe(0);
    expect(mediaEl().paused).toBe(false);
  });

  it('Klick neben den Player schaltet weiter (SPEC §6)', async () => {
    await mediaQuiz('sound');
    await present(2);
    await waitFor(() => expect(mediaEl()).toHaveAttribute('src'));
    await userEvent.click(stage());
    expect(stepInUrl()).toBe(3);
  });

  it('nach dem Ende: ↺ und erneutes Abspielen von vorn', async () => {
    await mediaQuiz('sound');
    await present(2);
    await waitFor(() => expect(mediaEl()).toHaveAttribute('src'));
    await userEvent.keyboard(' ');
    mediaEl().dispatchEvent(new Event('ended'));
    await waitFor(() => expect(player()).toHaveAccessibleName('Audio: Nochmal abspielen'));
  });

  it('→ schaltet weiter; Auflösung zeigt Player erneut und die Antwort beim Aufdecken', async () => {
    await mediaQuiz('video');
    await present(2);
    await userEvent.keyboard('{ArrowRight}');
    expect(stage()).toHaveTextContent('Auflösung Runde 1');
    // Leertaste auf einer Folie ohne Medium = weiter
    await userEvent.keyboard(' ');
    expect(stepInUrl()).toBe(4);
    expect(screen.queryByTestId('answer')).not.toBeInTheDocument();
    expect(player()).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByTestId('answer')).toHaveTextContent('Titanic');
    expect(player()).toBeInTheDocument(); // in der Auflösung erneut abspielbar
  });

  it('ohne Datei ist das Quiz unvollständig und wird nicht präsentiert', async () => {
    await mediaQuiz('sound', false);
    setHash(`#/quiz/${quizId}/praesentieren/2`);
    render(<App openStorage={async () => storage} />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Dieses Quiz ist noch unvollständig');
    expect(alert).toHaveTextContent('1 Problem');
    expect(within(alert).getByRole('link', { name: 'Zum Editor' })).toHaveAttribute('href', `#/quiz/${quizId}`);
    expect(screen.queryByRole('region', { name: 'Präsentation' })).not.toBeInTheDocument();
  });
});

describe('Präsentation – Bildfrage', () => {
  async function imageQuiz(answers: string[]) {
    storage = await memoryStorage();
    const quiz = await storage.quizzes.create('Bilder');
    quizId = quiz.id;
    const r = await storage.quizzes.addRound(quiz.id);
    const q = await storage.quizzes.addQuestion(r.id, 'image');
    await storage.quizzes.updateQuestion(q.id, { text: 'Wer ist das?' });
    for (const answer of answers) {
      const m = await storage.media.add(new File(['img'], `${answer}.png`, { type: 'image/png' }));
      const img = await storage.quizzes.addImage(q.id, m.id);
      await storage.quizzes.updateImage(img.id, { answer });
    }
  }

  it('zeigt alle Bilder mit Buchstaben, Antworten erst beim Aufdecken', async () => {
    await imageQuiz(['Einstein', 'Curie', 'Newton']);
    await present(2);
    expect(stage()).toHaveTextContent('Wer ist das?');
    const imgs = await within(stage()).findAllByRole('img');
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual(['Bild a', 'Bild b', 'Bild c']);
    expect(stage()).not.toHaveTextContent('Einstein');

    await userEvent.keyboard('{ArrowRight}{ArrowRight}'); // Auflösung-Titel, verdeckt
    expect(screen.queryAllByTestId('image-answer')).toHaveLength(0);
    expect(stage()).not.toHaveTextContent('Einstein');

    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getAllByTestId('image-answer').map((c) => c.textContent)).toEqual(['Einstein', 'Curie', 'Newton']);
  });

  it('ein einzelnes Bild bekommt keinen Buchstaben', async () => {
    await imageQuiz(['Eiffelturm']);
    await present(5); // aufgedeckt
    expect((await within(stage()).findByRole('img')).getAttribute('alt')).toBe('Bild');
    expect(screen.getAllByTestId('image-answer').map((c) => c.textContent)).toEqual(['Eiffelturm']);
  });
});

describe('Präsentation – Multiple Choice', () => {
  beforeEach(async () => {
    storage = await memoryStorage();
    const quiz = await storage.quizzes.create('MC');
    quizId = quiz.id;
    const r = await storage.quizzes.addRound(quiz.id);
    const q = await storage.quizzes.addQuestion(r.id, 'choice');
    await storage.quizzes.updateQuestion(q.id, { text: 'Hauptstadt von Frankreich?' });
    const c = await storage.quizzes.addOption(q.id);
    await storage.quizzes.updateOption(q.options[0].id, { text: 'Lyon' });
    await storage.quizzes.updateOption(q.options[1].id, { text: 'Paris' });
    await storage.quizzes.updateOption(c.id, { text: 'Marseille' });
    await storage.quizzes.setCorrectOption(q.options[1].id);
  });

  const choices = () =>
    within(stage())
      .getAllByRole('listitem')
      .map((li) => [li.textContent, li.getAttribute('data-state')]);

  it('zeigt die Optionen mit Buchstaben, ohne die Lösung zu verraten', async () => {
    await present(2); // Start, Runde 1, Frage 1
    expect(stage()).toHaveTextContent('Hauptstadt von Frankreich?');
    expect(choices()).toEqual([
      ['aLyon', 'neutral'],
      ['bParis', 'neutral'],
      ['cMarseille', 'neutral'],
    ]);
  });

  it('Auflösung: erst neutral, dann richtige hervorgehoben und falsche ausgegraut', async () => {
    await present(4); // Auflösung Frage 1, verdeckt
    expect(choices().map(([, s]) => s)).toEqual(['neutral', 'neutral', 'neutral']);
    await userEvent.keyboard('{ArrowRight}');
    expect(choices()).toEqual([
      ['aLyon', 'wrong'],
      ['bParis✓', 'correct'],
      ['cMarseille', 'wrong'],
    ]);
    expect(within(stage()).getByLabelText('richtig')).toBeInTheDocument();
    // keine Textantwort-Box bei MC
    expect(screen.queryByTestId('answer')).not.toBeInTheDocument();
  });
});
