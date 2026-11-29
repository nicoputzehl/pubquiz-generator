import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HomePage } from './HomePage';
import { renderWithStorage, setHash } from '../test/renderApp';
import { memoryStorage } from '../test/fakeStorage';

beforeEach(() => setHash('#/'));
afterEach(() => vi.restoreAllMocks());

describe('HomePage', () => {
  it('zeigt einen leeren Zustand und legt ein neues Quiz an', async () => {
    const { storage } = await renderWithStorage(<HomePage />);
    expect(await screen.findByText('Noch keine Quiz vorhanden.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Neues Quiz' }));
    const [quiz] = await storage.quizzes.list();
    expect(quiz.title).toBe('Neues Quiz');
    await waitFor(() => expect(window.location.hash).toBe(`#/quiz/${quiz.id}`));
  });

  it('listet Quiz mit Runden- und Fragenanzahl', async () => {
    const storage = await memoryStorage();
    const quiz = await storage.quizzes.create('Kneipenquiz');
    const r = await storage.quizzes.addRound(quiz.id);
    await storage.quizzes.addQuestion(r.id);

    await renderWithStorage(<HomePage />, storage);
    const item = (await screen.findByRole('link', { name: 'Kneipenquiz' })).closest('li')!;
    expect(item).toHaveTextContent('1 Runde · 1 Frage');
    expect(within(item).getByRole('link', { name: 'Präsentieren' })).toHaveAttribute(
      'href',
      `#/quiz/${quiz.id}/praesentieren/0`,
    );
  });

  it('löscht ein Quiz erst nach Bestätigung', async () => {
    const storage = await memoryStorage();
    await storage.quizzes.create('Weg damit');
    await renderWithStorage(<HomePage />, storage);
    const del = await screen.findByRole('button', { name: 'Löschen: Weg damit' });

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    await userEvent.click(del);
    expect(await storage.quizzes.list()).toHaveLength(1);

    vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
    await userEvent.click(del);
    expect(await screen.findByText('Noch keine Quiz vorhanden.')).toBeInTheDocument();
    expect(await storage.quizzes.list()).toHaveLength(0);
  });
});
