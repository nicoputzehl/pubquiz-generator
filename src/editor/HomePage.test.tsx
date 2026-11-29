import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HomePage } from './HomePage';
import { renderWithStorage, setHash } from '../test/renderApp';
import { memoryStorage } from '../test/fakeStorage';
import { downloader } from '../transfer/download';
import { exportQuiz } from '../transfer/quizTransfer';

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

describe('HomePage – Export / Import', () => {
  it('exportiert ein Quiz als ZIP-Download mit dem Quiznamen', async () => {
    const storage = await memoryStorage();
    const quiz = await storage.quizzes.create('Kneipenquiz');
    const download = vi.spyOn(downloader, 'save').mockImplementation(() => {});
    await renderWithStorage(<HomePage />, storage);

    await userEvent.click(await screen.findByRole('button', { name: 'Exportieren: Kneipenquiz' }));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    const [blob, name] = download.mock.calls[0];
    expect(name).toBe('Kneipenquiz.zip');
    expect(blob.type).toBe('application/zip');
    expect(await storage.quizzes.get(quiz.id)).toBeDefined();
  });

  it('importiert einen Export als neues Quiz und meldet es', async () => {
    const storage = await memoryStorage();
    const quiz = await storage.quizzes.create('Kneipenquiz');
    await storage.quizzes.addRound(quiz.id, 'R1');
    const zip = new File([await exportQuiz(storage, quiz.id)], 'kneipenquiz.zip', { type: 'application/zip' });
    await renderWithStorage(<HomePage />, storage);
    await screen.findByRole('link', { name: 'Kneipenquiz' });

    await userEvent.upload(screen.getByLabelText('Quiz importieren'), zip);
    expect(await screen.findByRole('status')).toHaveTextContent('„Kneipenquiz“ wurde importiert.');
    expect(screen.getAllByRole('link', { name: 'Kneipenquiz' })).toHaveLength(2);
    expect(await storage.quizzes.list()).toHaveLength(2);
  });

  it('meldet ungültige Dateien verständlich', async () => {
    await renderWithStorage(<HomePage />);
    await screen.findByText('Noch keine Quiz vorhanden.');
    await userEvent.upload(screen.getByLabelText('Quiz importieren'), new File(['hallo'], 'notiz.zip', { type: 'application/zip' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('„notiz.zip“ ist keine ZIP-Datei.');
    expect(screen.getByText('Noch keine Quiz vorhanden.')).toBeInTheDocument();
  });
});
