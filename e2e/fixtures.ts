import { test as base } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Jeder Test bekommt ein frisches, *dauerhaftes* Browserprofil und leeres OPFS.
 *
 * - WebKit verweigert OPFS-Sync-Handles in flüchtigen Profilen (wie im privaten Safari-Fenster),
 *   mit dem Playwright-Standardkontext würde der Speicher dort nie starten.
 * - Playwright-WebKit legt OPFS außerhalb des Profilordners ab – also vor jedem Test leeren.
 *   Deshalb laufen die E2E-Tests auch nacheinander (workers: 1).
 * - Kein `viewport` übergeben: damit treffen Klicks im persistenten WebKit-Kontext daneben.
 */
export const test = base.extend({
  context: async ({ playwright, browserName, baseURL }, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pubquiz-e2e-${browserName}-`));
    const context = await playwright[browserName].launchPersistentContext(dir, {
      baseURL,
      // keine Testtöne aus den Lautsprechern
      ...(browserName === 'chromium' ? { args: ['--mute-audio'] } : {}),
    });
    await use(context);
    await context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  },
  page: async ({ context }, use) => {
    const page = context.pages()[0] ?? (await context.newPage());
    // Statische Datei derselben Herkunft öffnen (startet die App nicht → keine Datei-Sperren)
    await page.goto('icons/icon-192.png');
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const names: string[] = [];
      for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
      for (const name of names) await root.removeEntry(name, { recursive: true });
    });
    await use(page);
  },
});

export { expect } from '@playwright/test';
