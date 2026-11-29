import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Etappe 8: Quiz als .zip exportieren und als Kopie wieder importieren. */

const icon = (name: string) => path.join(import.meta.dirname, '..', 'public', 'icons', name);
const media = (name: string) => path.join(import.meta.dirname, 'media', name);

async function fill(scope: Locator | Page, label: string, value: string) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

test('Export als ZIP, Original löschen, Import stellt Quiz samt Medien wieder her', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Quiz' }).click();
  await fill(page, 'Titel des Quiz', 'Reisequiz');
  await page.getByRole('button', { name: '+ Runde' }).click();
  const round = page.getByRole('article', { name: 'Runde 1' });
  await fill(round, 'Name der Runde', 'Bilder und Töne');

  await round.getByRole('button', { name: '+ Bildfrage' }).click();
  const q1 = round.getByRole('listitem', { name: 'Frage 1', exact: true });
  await fill(q1, 'Frage', 'Welches Icon ist größer?');
  await q1.getByLabel('+ Bilder hinzufügen').setInputFiles([icon('icon-192.png'), icon('icon-512.png')]);
  await fill(q1, 'Antwort zu Bild a', 'Klein');
  await fill(q1, 'Antwort zu Bild b', 'Groß');
  await expect(q1.getByRole('img', { name: 'Bild b' })).toHaveJSProperty('naturalWidth', 512);

  await round.getByRole('button', { name: '+ Soundfrage' }).click();
  const q2 = round.getByRole('listitem', { name: 'Frage 2', exact: true });
  await fill(q2, 'Frage', 'Welcher Ton ist das?');
  await q2.getByLabel('Audiodatei auswählen').setInputFiles(media('ton.wav'));
  await expect(q2.getByTestId('media-info')).toContainText('ton.wav');
  await fill(q2, 'Antwort', 'Stille');

  // Export aus dem Editor
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportieren: Reisequiz' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('Reisequiz.zip');
  const zipPath = testInfo.outputPath('Reisequiz.zip');
  await download.saveAs(zipPath);

  // Original löschen – damit verschwinden auch seine Mediendateien
  await page.getByRole('link', { name: '← Alle Quiz' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Löschen: Reisequiz' }).click();
  await expect(page.getByText('Noch keine Quiz vorhanden.')).toBeVisible();

  // Import
  await page.getByLabel('Quiz importieren').setInputFiles(zipPath);
  await expect(page.getByRole('status')).toHaveText('„Reisequiz“ wurde importiert.');

  // übersteht Reload, Inhalte und Medien sind vollständig
  await page.reload();
  await page.getByRole('link', { name: 'Reisequiz' }).click();
  const r = page.getByRole('article', { name: 'Runde 1' });
  await expect(r.getByLabel('Name der Runde', { exact: true })).toHaveValue('Bilder und Töne');
  const i1 = r.getByRole('listitem', { name: 'Frage 1', exact: true });
  await expect(i1.getByLabel('Antwort zu Bild b', { exact: true })).toHaveValue('Groß');
  await expect(i1.getByRole('img', { name: 'Bild a' })).toHaveJSProperty('naturalWidth', 192);
  await expect(i1.getByRole('img', { name: 'Bild b' })).toHaveJSProperty('naturalWidth', 512);
  await expect(r.getByRole('listitem', { name: 'Frage 2', exact: true }).getByTestId('media-info')).toContainText('ton.wav');

  // vollständig → präsentierbar
  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  const stage = page.getByRole('region', { name: 'Präsentation' });
  await expect(stage).toHaveText('Reisequiz');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(stage.getByRole('img', { name: 'Bild b' })).toHaveJSProperty('naturalWidth', 512);
});

test('Import einer fremden Datei zeigt eine verständliche Meldung', async ({ page }, testInfo) => {
  await page.goto('/');
  const notZip = testInfo.outputPath('urlaub.zip');
  (await import('node:fs')).writeFileSync(notZip, 'kein zip');
  await page.getByLabel('Quiz importieren').setInputFiles(notZip);
  await expect(page.getByRole('alert')).toHaveText('„urlaub.zip“ ist keine ZIP-Datei.');
  await expect(page.getByText('Noch keine Quiz vorhanden.')).toBeVisible();
});
