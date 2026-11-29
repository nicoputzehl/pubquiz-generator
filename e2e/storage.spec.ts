import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// Nutzt window.__storage aus dem E2E-Build (VITE_E2E), solange es noch keine Medien-UI gibt.
type E2EWindow = Window & {
  __storage: {
    media: {
      add(f: File): Promise<{ id: string }>;
      list(): Promise<{ id: string; size: number; mime: string }[]>;
      file(id: string): Promise<File>;
      remove(id: string): Promise<void>;
    };
  };
};

const ready = (page: Page) => page.waitForFunction(() => !!(window as unknown as E2EWindow).__storage);

async function addMedia(page: Page, sizeBytes: number) {
  return page.evaluate(async (size) => {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = i % 251;
    const m = await (window as unknown as E2EWindow).__storage.media.add(new File([bytes], 'clip.mp4', { type: 'video/mp4' }));
    return m.id;
  }, sizeBytes);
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
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.getByTestId('db-info')).toHaveText(/SQLite 3\.\d+\.\d+ · Schema-Version 1/);
  await expect(page.getByTestId('media-totals')).toHaveText('0 Mediendateien (0 B)');
});

test('Medien und Metadaten überstehen einen Reload byte-genau', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const id = await addMedia(page, 20 * 1024 * 1024);
  const before = await checksum(page, id);
  expect(before.size).toBe(20 * 1024 * 1024);

  await page.reload();
  await ready(page);
  expect(await checksum(page, id)).toEqual(before);

  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.getByTestId('media-totals')).toHaveText('1 Mediendatei (20,0 MB)');

  await page.evaluate((id) => (window as unknown as E2EWindow).__storage.media.remove(id), id);
  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => (window as unknown as E2EWindow).__storage.media.list())).toEqual([]);
});

test('Daten sind auch offline verfügbar', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Offline-Reload in Playwright-WebKit nicht testbar');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ready(page);
  const id = await addMedia(page, 1024);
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
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.getByTestId('db-info')).toBeVisible();
});
