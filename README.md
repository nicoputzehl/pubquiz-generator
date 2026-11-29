# Pubquiz Generator

Offline-PWA zum Erstellen und Präsentieren von Pubquiz. Spezifikation: [`SPEC.md`](SPEC.md), Umsetzungsplan: [`PLAN.md`](PLAN.md).

## Entwicklung

```
npm install
npm run dev          # Dev-Server (ohne Service Worker)
npm test             # Unit-Tests (Vitest)
npm run test:e2e     # E2E gegen Produktions-Build (Playwright: Chromium + WebKit)
npm run check        # Typecheck + Unit + Build + E2E
```

Einmalig für E2E: `npx playwright install chromium webkit`.

Testmedien für die E2E-Tests (`e2e/media/`) erzeugt `node scripts/make-media-fixtures.mjs` neu (ohne ffmpeg).

## Deployment

Push auf `main` → GitHub Action testet, baut und deployt auf GitHub Pages
(`https://nicoputzehl.github.io/pubquiz-generator/`).

Einmalig im Repo einrichten: **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.

### Wechsel auf eigene Subdomain (vor echten Daten!)

Lokale Daten hängen an der Adresse – nach einem Wechsel ist die App leer.

1. DNS: `CNAME`-Eintrag der Subdomain → `nicoputzehl.github.io`
2. `public/CNAME` mit der Subdomain anlegen
3. In `.github/workflows/deploy.yml` die Zeile `BASE_PATH: /pubquiz-generator/` entfernen
4. Settings → Pages → Custom domain eintragen, „Enforce HTTPS“ aktivieren
