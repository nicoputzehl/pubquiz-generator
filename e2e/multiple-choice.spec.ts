import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Etappe 4: Multiple-Choice-Frage anlegen und mit Auflösung präsentieren. */

async function fill(scope: Locator | Page, label: string, value: string) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

test('MC-Frage anlegen, richtige Option markieren, präsentieren und auflösen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Quiz' }).click();
  await fill(page, 'Titel des Quiz', 'MC-Quiz');
  await page.getByRole('button', { name: '+ Runde' }).click();
  const round = page.getByRole('article', { name: 'Runde 1' });
  await round.getByRole('button', { name: '+ Multiple Choice' }).click();

  const q = round.getByRole('listitem', { name: 'Frage 1', exact: true });
  await fill(q, 'Frage', 'Hauptstadt von Frankreich?');
  await fill(q, 'Option a', 'Lyon');
  await fill(q, 'Option b', 'Paris');
  await q.getByRole('button', { name: '+ Option' }).click();
  await expect(q.getByLabel('Option c', { exact: true })).toBeFocused();
  await fill(q, 'Option c', 'Marseille');
  await q.getByRole('radio', { name: 'Option b ist richtig' }).check();

  // übersteht Reload
  await page.reload();
  const q2 = page.getByRole('article', { name: 'Runde 1' }).getByRole('listitem', { name: 'Frage 1', exact: true });
  await expect(q2.getByRole('radio', { name: 'Option b ist richtig' })).toBeChecked();
  await expect(q2.getByLabel('Option c', { exact: true })).toHaveValue('Marseille');

  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  const stage = page.getByRole('region', { name: 'Präsentation' });
  const choice = (letter: string) => stage.getByRole('listitem').filter({ hasText: new RegExp(`^${letter}`) });

  await expect(stage).toHaveText('MC-Quiz'); // geladen, bevor Tasten gedrückt werden
  await page.keyboard.press('ArrowRight'); // Runde 1
  await page.keyboard.press('ArrowRight'); // Frage
  await expect(stage).toContainText('Hauptstadt von Frankreich?');
  await expect(stage.getByRole('listitem')).toHaveCount(3);
  await expect(stage.locator('[data-state="correct"]')).toHaveCount(0);

  await page.keyboard.press('ArrowRight'); // Auflösung Runde 1
  await page.keyboard.press('ArrowRight'); // Frage verdeckt
  await expect(stage.locator('[data-state="correct"]')).toHaveCount(0);
  await page.keyboard.press('ArrowRight'); // aufgedeckt
  await expect(choice('b')).toHaveAttribute('data-state', 'correct');
  await expect(choice('a')).toHaveAttribute('data-state', 'wrong');
  await expect(choice('c')).toHaveAttribute('data-state', 'wrong');
});
