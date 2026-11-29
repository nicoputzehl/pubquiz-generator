import { expect, test } from '@playwright/test';

test('App lädt und zeigt den Startzustand', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pubquiz Generator' })).toBeVisible();
  await expect(page.getByText('Noch keine Quiz vorhanden.')).toBeVisible();
});

test('Manifest ist installierbar konfiguriert', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(new URL(href!, page.url()).toString())).json();
  expect(manifest).toMatchObject({ name: 'Pubquiz Generator', display: 'standalone', lang: 'de' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  );
});

test('App startet offline über den Service Worker', async ({ page, context, browserName }) => {
  // Playwright-WebKit kann Offline-Reloads mit Service Worker nicht zuverlässig (siehe Storage-Spike);
  // Safari wird manuell geprüft.
  test.skip(browserName === 'webkit', 'Offline-Reload in Playwright-WebKit nicht testbar');

  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // Seite wird ab jetzt vom Service Worker kontrolliert
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Pubquiz Generator' })).toBeVisible();
});
