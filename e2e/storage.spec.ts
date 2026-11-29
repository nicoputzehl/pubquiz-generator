import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Nutzt window.__storage aus dem E2E-Build (VITE_E2E) für große Dateien und Prüfsummen.
type E2EWindow = Window & {
  __storage: {
    media: {
      add(f: File): Promise<{ id: string }>;
      list(): Promise<{ id: string; size: number; mime: string }[]>;
      file(id: string): Promise<File>;
      removeUnreferenced(): Promise<number>;
    };
    quizzes: {
      create(title: string): Promise<{ id: string }>;
      addRound(quizId: string): Promise<{ id: string }>;
      addQuestion(roundId: string, type: string): Promise<{ id: string }>;
      addImage(questionId: string, mediaId: string): Promise<unknown>;
      deleteQuiz(id: string): Promise<void>;
    };
  };
};

const ready = (page: Page) => page.waitForFunction(() => !!(window as unknown as E2EWindow).__storage);

/** Speichert ein Medium und hängt es an eine Bildfrage – unbenutzte Medien räumt die App beim Start weg. */
async function addMedia(page: Page, sizeBytes: number, { referenced = true } = {}) {
  return page.evaluate(
    async ({ size, referenced }) => {
      const s = (window as unknown as E2EWindow).__storage;
      const bytes = new Uint8Array(size);
      for (let i = 0; i < size; i++) bytes[i] = i % 251;
      const m = await s.media.add(new File([bytes], 'bild.png', { type: 'image/png' }));
      let quizId: string | null = null;
      if (referenced) {
        quizId = (await s.quizzes.create('Medien-Test')).id;
        const q = await s.quizzes.addQuestion((await s.quizzes.addRound(quizId)).id, 'image');
        await s.quizzes.addImage(q.id, m.id);
      }
      return { id: m.id, quizId };
    },
    { size: sizeBytes, referenced },
  );
}

async function checksum(page: Page, id: string) {
  return page.evaluate(async (id) => {
    const f = await (window as unknown as E2EWindow).__storage.media.file(id);
    const buf = new Uint8Array(await f.arrayBuffer());
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum = (sum + buf[i] * (i % 7 + 1)) % 1_000_000_007;
    return { size: f.size, sum };
  }, id);
}

test('Speicher startet mit aktuellem Schema', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page.getByTestId('db-info')).toHaveText(/SQLite 3\.\d+\.\d+ · Schema-Version \d+/);
  await expect(page.getByTestId('media-totals')).toHaveText('0 Mediendateien (0 B)');
});

test('Medien und Metadaten überstehen einen Reload byte-genau', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const { id, quizId } = await addMedia(page, 20 * 1024 * 1024);
  const before = await checksum(page, id);
  expect(before.size).toBe(20 * 1024 * 1024);

  await page.reload();
  await ready(page);
  expect(await checksum(page, id)).toEqual(before);

  await page.getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page.getByTestId('media-totals')).toHaveText('1 Mediendatei (20,0 MB)');

  // Quiz löschen → Medium verwaist → beim nächsten Start aufgeräumt
  await page.evaluate((quizId) => (window as unknown as E2EWindow).__storage.quizzes.deleteQuiz(quizId!), quizId);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => (window as unknown as E2EWindow).__storage.media.list())).toEqual([]);
});

test('unbenutzte Medien werden beim Start aufgeräumt', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await addMedia(page, 1024, { referenced: false });
  expect(await page.evaluate(() => (window as unknown as E2EWindow).__storage.media.list())).toHaveLength(1);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => (window as unknown as E2EWindow).__storage.media.list())).toEqual([]);
});

test('Daten sind auch offline verfügbar', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Offline-Reload in Playwright-WebKit nicht testbar');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ready(page);
  const { id } = await addMedia(page, 1024);
  const before = await checksum(page, id);

  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  expect(await checksum(page, id)).toEqual(before);
});

test('zweites Fenster bekommt eine verständliche Meldung statt kaputter Daten', async ({ page, context }) => {
  await page.goto('/');
  await ready(page);
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByRole('alert')).toContainText('bereits in einem anderen Fenster', { timeout: 15_000 });
  // erstes Fenster arbeitet weiter
  await page.getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page.getByTestId('db-info')).toBeVisible();
});
