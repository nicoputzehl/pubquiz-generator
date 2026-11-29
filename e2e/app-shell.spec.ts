import { expect, test } from './fixtures';

test('App lädt und zeigt den Startzustand', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pubquiz Generator' })).toBeVisible();
  await expect(page.getByText('Noch keine Quiz vorhanden.')).toBeVisible();
});

test('Browser-Hinweise: Safari-Tab bekommt ein Banner, Chrome nur einen Tipp in den Einstellungen', async ({ page, browserName }) => {
  await page.goto('/');
  await expect(page.getByText('Noch keine Quiz vorhanden.')).toBeVisible();
  const banner = page.getByRole('complementary', { name: 'Hinweis zum Browser' });

  if (browserName === 'webkit') {
    // Playwright-WebKit meldet sich wie Safari im normalen Tab
    await expect(banner).toContainText('Zum Dock hinzufügen');
    await banner.getByRole('button', { name: 'Verstanden' }).click();
    await expect(banner).toBeHidden();
    await page.reload();
    await expect(page.getByText('Noch keine Quiz vorhanden.')).toBeVisible();
    await expect(banner).toBeHidden();
    await page.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('heading', { name: 'Hinweise zu diesem Browser' })).toBeVisible();
    await expect(page.getByText(/eigenen Speicher/)).toBeVisible();
  } else {
    await expect(banner).toHaveCount(0);
    await page.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page.getByText(/App installieren/)).toBeVisible();
  }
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
