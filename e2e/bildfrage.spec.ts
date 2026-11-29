import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Etappe 5: Bildfrage mit echtem Datei-Upload anlegen und präsentieren. */

const icon = (name: string) => path.join(import.meta.dirname, '..', 'public', 'icons', name);

async function fill(scope: Locator | Page, label: string, value: string) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

test('Bildfrage: Bilder hochladen, Antworten pro Bild, präsentieren und auflösen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Quiz' }).click();
  await fill(page, 'Titel des Quiz', 'Bilderquiz');
  await page.getByRole('button', { name: '+ Runde' }).click();
  const round = page.getByRole('article', { name: 'Runde 1' });
  await round.getByRole('button', { name: '+ Bildfrage' }).click();

  const q = round.getByRole('listitem', { name: 'Frage 1', exact: true });
  await fill(q, 'Frage', 'Welches Icon ist größer?');
  await q.getByLabel('+ Bilder hinzufügen').setInputFiles([icon('icon-192.png'), icon('icon-512.png')]);
  await fill(q, 'Antwort zu Bild a', 'Klein');
  await fill(q, 'Antwort zu Bild b', 'Groß');
  // Vorschaubilder sind echt geladen
  await expect(q.getByRole('img', { name: 'Bild b' })).toHaveJSProperty('naturalWidth', 512);

  // übersteht Reload
  await page.reload();
  const q2 = page.getByRole('article', { name: 'Runde 1' }).getByRole('listitem', { name: 'Frage 1', exact: true });
  await expect(q2.getByLabel('Antwort zu Bild a', { exact: true })).toHaveValue('Klein');
  await expect(q2.getByLabel('Antwort zu Bild b', { exact: true })).toHaveValue('Groß');

  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  const stage = page.getByRole('region', { name: 'Präsentation' });
  await expect(stage).toHaveText('Bilderquiz');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(stage).toContainText('Welches Icon ist größer?');
  await expect(stage.getByRole('img', { name: 'Bild a' })).toHaveJSProperty('naturalWidth', 192);
  await expect(stage.getByRole('img', { name: 'Bild b' })).toHaveJSProperty('naturalWidth', 512);
  await expect(stage).not.toContainText('Groß');

  await page.keyboard.press('ArrowRight'); // Auflösung Runde 1
  await page.keyboard.press('ArrowRight'); // verdeckt
  await expect(page.getByTestId('image-answer')).toHaveCount(0);
  await page.keyboard.press('ArrowRight'); // aufgedeckt
  await expect(page.getByTestId('image-answer')).toHaveText(['Klein', 'Groß']);

  // Bilder bleiben im 16:9-Rahmen (nicht abgeschnitten, nicht überlaufend)
  const stageBox = (await stage.boundingBox())!;
  for (const name of ['Bild a', 'Bild b']) {
    const box = (await stage.getByRole('img', { name }).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(stageBox.y + stageBox.height + 1);
  }
});

test('Bild entfernen und Frage löschen räumt Mediendateien auf', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Quiz' }).click();
  await page.getByRole('button', { name: '+ Runde' }).click();
  const round = page.getByRole('article', { name: 'Runde 1' });
  await round.getByRole('button', { name: '+ Bildfrage' }).click();
  const q = round.getByRole('listitem', { name: 'Frage 1', exact: true });
  await q.getByLabel('+ Bilder hinzufügen').setInputFiles([icon('icon-192.png'), icon('icon-512.png')]);
  await expect(q.getByRole('img')).toHaveCount(2);

  await q.getByRole('button', { name: 'Bild a entfernen' }).click();
  await expect(q.getByRole('img')).toHaveCount(1);

  page.once('dialog', (d) => d.accept());
  await q.getByRole('button', { name: 'Frage löschen' }).click();
  await expect(round.getByText('Noch keine Fragen in dieser Runde.')).toBeVisible();

  await page.getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page.getByTestId('media-totals')).toHaveText('0 Mediendateien (0 B)');
});
