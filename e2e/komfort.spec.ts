import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Etappe 7: Umsortieren per Drag & Drop, Duplizieren, Prüfung vor dem Präsentieren. */

type S = {
  quizzes: {
    create(t: string): Promise<{ id: string }>;
    addRound(q: string, title?: string): Promise<{ id: string }>;
    addQuestion(r: string, type?: string): Promise<{ id: string; options: { id: string }[] }>;
    updateQuestion(id: string, p: object): Promise<void>;
    updateOption(id: string, p: object): Promise<void>;
    setCorrectOption(id: string): Promise<void>;
  };
};
const storage = (page: Page) => page.waitForFunction(() => !!(window as unknown as { __storage: S }).__storage);

/** Legt ein vollständiges Quiz an: 2 Runden, Runde 1 mit 3 offenen Fragen + 1 MC-Frage. */
async function seed(page: Page) {
  await page.goto('/');
  await storage(page);
  return page.evaluate(async () => {
    const s = (window as unknown as { __storage: S }).__storage.quizzes;
    const quiz = await s.create('Komfort');
    const r1 = await s.addRound(quiz.id, 'Erste Runde');
    await s.addRound(quiz.id, 'Zweite Runde').then(async (r2) => {
      const q = await s.addQuestion(r2.id);
      await s.updateQuestion(q.id, { text: 'R2', answer: 'x' });
    });
    for (const text of ['A', 'B', 'C']) {
      const q = await s.addQuestion(r1.id);
      await s.updateQuestion(q.id, { text, answer: text.toLowerCase() });
    }
    const mc = await s.addQuestion(r1.id, 'choice');
    await s.updateQuestion(mc.id, { text: 'MC' });
    await s.updateOption(mc.options[0].id, { text: 'eins' });
    await s.updateOption(mc.options[1].id, { text: 'zwei' });
    await s.setCorrectOption(mc.options[0].id);
    return quiz.id;
  });
}

/**
 * Zieht per Maus am Griff `from` auf die Position von `to` (in kleinen Schritten, wie ein Mensch).
 * Beide Griffe müssen gleichzeitig sichtbar sein – der Test nutzt dafür ein hohes Fenster.
 */
async function drag(page: Page, from: Locator, to: Locator, { overshoot = 0, item = '*' } = {}) {
  await to.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 5 });
  // overshoot: über das Ziel hinaus ziehen (große Elemente wie Runden tauschen erst dann)
  // im Fenster bleiben – außerhalb liefert Chromium keine Mausereignisse
  await page.mouse.move(b.x + b.width / 2, Math.max(5, b.y + b.height / 2 - overshoot), { steps: 20 });
  await expect(page.locator('[data-dragging]')).toHaveCount(1);
  await expect(makingRoom(page, item)).not.toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator('[data-dragging]')).toHaveCount(0);
}

/**
 * Sortierbare Elemente, die gerade Platz machen (verschoben, aber nicht selbst gezogen).
 * Erst wenn eines davon existiert, hat dnd-kit das neue Ziel erkannt – vorher abzulegen
 * würde an der alten Position ablegen.
 */
const makingRoom = (page: Page, item = '*') =>
  page.locator(`${item}:not([data-dragging])[style*="translate3d"]:not([style*="translate3d(0px, 0px"])`);

/** Rundennamen in Anzeigereihenfolge. */
const roundNames = (page: Page) =>
  page.locator('article').evaluateAll((els) => els.map((e) => (e.querySelector('input[type="text"]') as HTMLInputElement).value));

/** Rundennamen, wie sie in der Datenbank stehen. */
const savedRoundTitles = (page: Page, quizId: string) =>
  page.evaluate(async (quizId) => {
    const s = (window as unknown as { __storage: { quizzes: { get(id: string): Promise<{ rounds: { title: string }[] }> } } }).__storage;
    return (await s.quizzes.get(quizId)).rounds.map((r) => r.title);
  }, quizId);

/** Fragetexte einer Runde in Anzeigereihenfolge. */
const questionTexts = (round: Locator) =>
  round.locator('textarea[id^="question-"][id$="-text"]').evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));

test('Fragen und Runden per Maus umsortieren – Reihenfolge bleibt nach Reload', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2400 });
  const id = await seed(page);
  await page.goto(`/#/quiz/${id}`);
  const round1 = page.getByRole('article', { name: 'Runde 1' });
  await expect(round1.getByLabel('Name der Runde')).toHaveValue('Erste Runde');
  expect(await questionTexts(round1)).toEqual(['A', 'B', 'C', 'MC']);

  // Frage 3 (C) nach oben auf Frage 1
  await drag(page, round1.getByRole('button', { name: 'Frage 3 verschieben' }), round1.getByRole('button', { name: 'Frage 1 verschieben' }), {
    item: 'li.question',
  });
  await expect.poll(() => questionTexts(round1)).toEqual(['C', 'A', 'B', 'MC']);

  // Runde 2 über Runde 1
  await drag(page, page.getByRole('button', { name: 'Runde 2 verschieben' }), page.getByRole('button', { name: 'Runde 1 verschieben' }), {
    overshoot: 200,
    item: 'article',
  });
  // Reihenfolge so, wie sie auf dem Bildschirm steht – und gespeichert, bevor neu geladen wird
  await expect.poll(() => roundNames(page)).toEqual(['Zweite Runde', 'Erste Runde']);
  await expect.poll(() => savedRoundTitles(page, id)).toEqual(['Zweite Runde', 'Erste Runde']);

  await page.reload();
  await expect(page.getByRole('article', { name: 'Runde 1' }).getByLabel('Name der Runde')).toHaveValue('Zweite Runde');
  const erste = page.getByRole('article', { name: 'Runde 2' });
  await expect(erste.getByLabel('Name der Runde')).toHaveValue('Erste Runde');
  expect(await questionTexts(erste)).toEqual(['C', 'A', 'B', 'MC']);
});

test('MC-Optionen per Tastatur umsortieren', async ({ page }) => {
  const id = await seed(page);
  await page.goto(`/#/quiz/${id}`);
  const mc = page.getByRole('article', { name: 'Runde 1' }).getByRole('listitem', { name: 'Frage 4', exact: true });
  await expect(mc.getByLabel('Option a', { exact: true })).toHaveValue('eins');

  await mc.getByRole('button', { name: 'Option b verschieben' }).focus();
  await page.keyboard.press('Space');
  const dragging = page.locator('[data-dragging]');
  await expect(dragging).toHaveCount(1); // aufgenommen
  await page.keyboard.press('ArrowUp');
  // erst ablegen, wenn Option a Platz macht (= neues Ziel erkannt)
  await expect(makingRoom(page)).not.toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(dragging).toHaveCount(0);

  await expect(mc.getByLabel('Option a', { exact: true })).toHaveValue('zwei');
  await expect(mc.getByLabel('Option b', { exact: true })).toHaveValue('eins');
  // „richtig“ wandert mit der Option
  await expect(mc.getByRole('radio', { name: 'Option b ist richtig' })).toBeChecked();
  // gespeichert, bevor neu geladen wird
  await expect
    .poll(() =>
      page.evaluate(async (quizId) => {
        const s = (window as unknown as { __storage: { quizzes: { get(id: string): Promise<{ rounds: { questions: { options: { text: string }[] }[] }[] }> } } }).__storage;
        return (await s.quizzes.get(quizId)).rounds[0].questions[3].options.map((o) => o.text);
      }, id),
    )
    .toEqual(['zwei', 'eins']);
  await page.reload();
  await expect(page.getByRole('article', { name: 'Runde 1' }).getByRole('listitem', { name: 'Frage 4', exact: true }).getByLabel('Option a', { exact: true })).toHaveValue('zwei');
});

test('Frage duplizieren', async ({ page }) => {
  const id = await seed(page);
  await page.goto(`/#/quiz/${id}`);
  const round1 = page.getByRole('article', { name: 'Runde 1' });
  await round1.getByRole('button', { name: 'Frage 4 duplizieren' }).click();
  const copy = round1.getByRole('listitem', { name: 'Frage 5', exact: true });
  await expect(copy.getByLabel('Frage', { exact: true })).toHaveValue('MC');
  await expect(copy.getByLabel('Frage', { exact: true })).toBeFocused();
  await expect(copy.getByLabel('Option b', { exact: true })).toHaveValue('zwei');
  await expect(copy.getByRole('radio', { name: 'Option a ist richtig' })).toBeChecked();
});

test('Prüfung: Präsentieren gesperrt, Sprung zum Feld, Freigabe nach Behebung, direkter Link blockiert', async ({ page }) => {
  const id = await seed(page);
  await page.goto(`/#/quiz/${id}`);
  const round1 = page.getByRole('article', { name: 'Runde 1' });
  await round1.getByRole('button', { name: '+ Offene Frage' }).click();

  await expect(page.getByRole('button', { name: 'Präsentieren ▶' })).toBeDisabled();
  await page.getByText('2 Probleme – Präsentieren erst nach Behebung möglich').click();
  await page.getByRole('button', { name: 'Runde 1 · Frage 5 Antwort fehlt.' }).click();
  const answer = round1.getByRole('listitem', { name: 'Frage 5', exact: true }).getByLabel('Antwort', { exact: true });
  await expect(answer).toBeFocused();

  // Direkter Präsentationslink aus der Quizliste ist ebenfalls gesperrt
  await page.goto(`/#/quiz/${id}/praesentieren/0`);
  await expect(page.getByRole('alert')).toContainText('Dieses Quiz ist noch unvollständig');
  await page.getByRole('link', { name: 'Zum Editor' }).click();

  const q5 = page.getByRole('article', { name: 'Runde 1' }).getByRole('listitem', { name: 'Frage 5', exact: true });
  await q5.getByLabel('Frage', { exact: true }).fill('Neu?');
  await q5.getByLabel('Antwort', { exact: true }).fill('Ja');
  await q5.getByLabel('Antwort', { exact: true }).blur();
  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  await expect(page.getByRole('region', { name: 'Präsentation' })).toHaveText('Komfort');
});
