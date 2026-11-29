import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Etappe 3: Quiz über die Oberfläche anlegen und vollständig präsentieren. */

async function fill(scope: ReturnType<Page["locator"]> | Page, label: string, value: string) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

async function createQuiz(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Quiz' }).click();
  await expect(page.getByLabel('Titel des Quiz')).toBeVisible();

  await fill(page, 'Titel des Quiz', 'Weihnachtsquiz');
  await fill(page, 'Erklärung zum Quiz (optional)', 'Regeln:\n- kein Handy\n- **leise** sein');

  await page.getByRole('button', { name: '+ Runde' }).click();
  const round = page.getByRole('article', { name: 'Runde 1' });
  await fill(round, 'Name der Runde', 'Geografie');

  const questions = [
    ['Hauptstadt von Frankreich?', 'Paris'],
    ['Längster Fluss der Welt?', 'Nil'],
  ];
  for (const [i, [text, answer]] of questions.entries()) {
    await round.getByRole('button', { name: '+ Offene Frage' }).click();
    // gezielt die neue Frage – sie erscheint erst nach dem Speichern
    const q = round.getByRole('listitem', { name: `Frage ${i + 1}`, exact: true });
    await expect(q.getByLabel('Frage', { exact: true })).toBeFocused();
    await fill(q, 'Frage', text);
    await fill(q, 'Antwort', answer);
  }
}

const stage = (page: Page) => page.getByRole('region', { name: 'Präsentation' });

test('Quiz anlegen, präsentieren inkl. Auflösung, Position übersteht Reload', async ({ page }) => {
  await createQuiz(page);

  // Daten überstehen einen Reload des Editors
  await page.reload();
  await expect(page.getByLabel('Titel des Quiz')).toHaveValue('Weihnachtsquiz');
  await expect(page.getByRole('article', { name: 'Runde 1' }).getByLabel('Antwort', { exact: true }).last()).toHaveValue('Nil');

  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  await expect(stage(page)).toHaveText('Weihnachtsquiz');

  await page.keyboard.press('ArrowRight');
  await expect(stage(page)).toContainText('kein Handy');
  await expect(stage(page).locator('strong')).toHaveText('leise');

  await page.keyboard.press('Space');
  await expect(stage(page)).toContainText('Geografie');

  await page.keyboard.press('PageDown'); // Presenter-Clicker
  await expect(stage(page)).toContainText('Runde 1 · Frage 1/2');
  await expect(stage(page)).toContainText('Hauptstadt von Frankreich?');

  await stage(page).click();
  await expect(stage(page)).toContainText('Frage 2/2');

  await page.keyboard.press('ArrowRight');
  await expect(stage(page)).toContainText('Auflösung Runde 1');

  await page.keyboard.press('ArrowRight');
  await expect(stage(page)).toContainText('Hauptstadt von Frankreich?');
  await expect(page.getByTestId('answer')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('answer')).toContainText('Paris');

  // Reload mitten in der Auflösung → gleiche Stelle
  await page.reload();
  await expect(page.getByTestId('answer')).toContainText('Paris');

  // Sprungliste → Abschluss
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').getByRole('button', { name: 'Abschluss' }).click();
  await expect(stage(page)).toHaveText('Danke fürs Mitspielen!');

  // Beenden → zurück im Editor
  await page.keyboard.press('g');
  await page.getByRole('button', { name: 'Präsentation beenden' }).click();
  await expect(page.getByLabel('Titel des Quiz')).toHaveValue('Weihnachtsquiz');

  // Quizliste zeigt Zusammenfassung
  await page.getByRole('link', { name: 'Quiz', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Weihnachtsquiz' })).toContainText('1 Runde · 2 Fragen');
});

test('Bühne bleibt 16:9 und füllt das Fenster', async ({ page }) => {
  await createQuiz(page);
  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  await expect(stage(page)).toBeVisible();

  for (const size of [
    { width: 1280, height: 720 },
    { width: 1024, height: 768 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(size);
    const box = (await stage(page).boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
    expect(Math.max(box.width / size.width, box.height / size.height)).toBeCloseTo(1, 2);
  }
});
