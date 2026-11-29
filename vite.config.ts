/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Pfad, unter dem die App ausgeliefert wird.
// GitHub-Pages-Standard-URL: BASE_PATH=/pubquiz-generator/ (setzt die GitHub Action).
// Eigene Subdomain später: BASE_PATH weglassen → "/".
// Achtung: Lokale Daten hängen am Origin + Pfad. Ein Wechsel bedeutet leere Daten.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // Neue Version nur auf Bestätigung aktivieren (SPEC §1)
      registerType: 'prompt',
      manifest: {
        name: 'Pubquiz Generator',
        short_name: 'Pubquiz',
        description: 'Pubquiz erstellen und präsentieren – offline.',
        lang: 'de',
        display: 'standalone',
        // relativ zum Manifest → folgt automatisch dem base-Pfad
        start_url: '.',
        scope: '.',
        background_color: '#14161c',
        theme_color: '#14161c',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,wasm,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  // SQLite-WASM lädt seine .wasm-Datei selbst – nicht vorbündeln (SPEC §2)
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
