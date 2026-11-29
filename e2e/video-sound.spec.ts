import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

/**
 * Etappe 6: Video- und Soundfrage mit echten Dateien (erzeugt mit scripts/make-media-fixtures.mjs).
 * Playwrights Chromium hat keinen H.264-Decoder → dort WebM; WebKit spielt MP4.
 */
const media = (name: string) => path.join(import.meta.dirname, 'media', name);

async function fill(scope: Locator | Page, label: string, value: string) {
  const field = scope.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

const mediaState = (stage: Locator) =>
  stage.locator('video, audio').evaluate((m: HTMLMediaElement) => ({ paused: m.paused, time: m.currentTime, ready: m.readyState }));

test('Video- und Soundfrage: hochladen, manuell abspielen, wiederholen, auflösen', async ({ page, browserName }) => {
  const clip = browserName === 'webkit' ? 'clip.mp4' : 'clip.webm';

  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Quiz' }).click();
  await fill(page, 'Titel des Quiz', 'Medienquiz');
  await page.getByRole('button', { name: '+ Runde' }).click();
  const round = page.getByRole('article', { name: 'Runde 1' });

  await round.getByRole('button', { name: '+ Videofrage' }).click();
  const q1 = round.getByRole('listitem', { name: 'Frage 1', exact: true });
  await fill(q1, 'Frage', 'Welche Farbe kommt zuerst?');
  await q1.getByLabel('Video auswählen').setInputFiles(media(clip));
  await expect(q1.getByTestId('media-info')).toContainText(clip);
  await fill(q1, 'Antwort', 'Blau');

  await round.getByRole('button', { name: '+ Soundfrage' }).click();
  const q2 = round.getByRole('listitem', { name: 'Frage 2', exact: true });
  await fill(q2, 'Frage', 'Welcher Ton ist das?');
  await q2.getByLabel('Audiodatei auswählen').setInputFiles(media('ton.wav'));
  await expect(q2.getByTestId('media-info')).toContainText('ton.wav');
  await fill(q2, 'Antwort', 'Kammerton A');

  await page.getByRole('link', { name: 'Präsentieren ▶' }).click();
  const stage = page.getByRole('region', { name: 'Präsentation' });
  await expect(stage).toHaveText('Medienquiz');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(stage).toContainText('Welche Farbe kommt zuerst?');

  // Video lädt, startet aber nicht von selbst
  await expect.poll(async () => (await mediaState(stage)).ready).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(300);
  expect(await mediaState(stage)).toMatchObject({ paused: true, time: 0 });

  // Leertaste spielt ab und schaltet NICHT weiter
  await page.keyboard.press('Space');
  await expect.poll(async () => (await mediaState(stage)).time).toBeGreaterThan(0.2);
  await expect(stage).toContainText('Welche Farbe kommt zuerst?');

  // P pausiert
  await page.keyboard.press('p');
  await expect.poll(async () => (await mediaState(stage)).paused).toBe(true);

  // R spielt von vorn
  const before = (await mediaState(stage)).time;
  await page.keyboard.press('r');
  await expect.poll(async () => (await mediaState(stage)).paused).toBe(false);
  expect((await mediaState(stage)).time).toBeLessThan(before);

  // → weiter zur Soundfrage (Video stoppt durch Folienwechsel)
  await page.keyboard.press('ArrowRight');
  await expect(stage).toContainText('Welcher Ton ist das?');
  const audioPlayer = stage.getByRole('button', { name: /^Audio:/ });
  await expect(audioPlayer).toHaveAccessibleName('Audio: Abspielen');

  // Klick auf den Player spielt ab und läuft bis zum Ende → „Nochmal abspielen“
  await audioPlayer.click();
  await expect(audioPlayer).toHaveAccessibleName('Audio: Nochmal abspielen', { timeout: 5000 });
  await expect(stage).toContainText('Welcher Ton ist das?'); // Klick hat nicht weitergeschaltet

  // Auflösung: Video erneut abspielbar, Antwort beim Aufdecken
  await page.keyboard.press('ArrowRight'); // Auflösung Runde 1
  await page.keyboard.press('ArrowRight'); // Video verdeckt
  await expect(page.getByTestId('answer')).toHaveCount(0);
  await page.keyboard.press('Space'); // spielt ab
  await expect.poll(async () => (await mediaState(stage)).paused).toBe(false);
  await page.keyboard.press('Enter'); // aufdecken
  await expect(page.getByTestId('answer')).toContainText('Blau');
  await expect(stage.getByRole('button', { name: /^Video:/ })).toBeVisible();
});
