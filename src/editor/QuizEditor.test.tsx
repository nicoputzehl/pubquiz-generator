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
    expect(screen.getByText('Zum Präsentieren mindestens eine Runde anlegen.')).toBeInTheDocument();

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
    expect(within(question).getByRole('status')).toHaveTextContent('Noch keine richtige Option markiert.');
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
    expect(within(question).queryByRole('status')).not.toBeInTheDocument();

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
