# Pubquiz Generator – Umsetzungsplan v1

Grundlage: `SPEC.md`. Jede Etappe ist ein vertikaler Schnitt, der am Ende benutzbar ist.
Umsetzung test-first; nach jeder Etappe Review gegen die Spec. Erweist sich beim Bauen etwas
als falsch, wird zuerst `SPEC.md` angepasst, dann der Code.

## ✅ Etappe 1 – Projekt-Setup & Deployment

- Vite + React + TypeScript, `vite-plugin-pwa` (Update nur auf Bestätigung, siehe SPEC §1)
- Test-Setup (Vitest + Testing Library; Playwright für E2E in Chromium und WebKit)
- GitHub-Repo, GitHub Action → GitHub Pages (zunächst Standard-URL `*.github.io`)
- Vite `base` und PWA-Scope so konfigurieren, dass ein späterer Wechsel auf eine Subdomain nur eine Config-Zeile + `CNAME` ist
- Zentrales Strings-Modul (Deutsch), Farben als CSS-Variablen

**Fertig, wenn:** leere App ist über GitHub Pages installierbar und startet offline.

**Später (vor echten Daten):** Subdomain von `nicoputzehl.de` einrichten (DNS-CNAME → GitHub Pages, `CNAME`-Datei, HTTPS erzwingen).

## ✅ Etappe 2 – Speicher-Schicht

- SQLite-WASM im Worker (`opfs-sahpool`), typisierte Worker-RPC
- Schema mit Version + Migrationen; UUIDs; relative Medienpfade
- Medien-Store in OPFS (Stream-Kopie, Lesen, Löschen)
- `persist()` anfordern, Status + Quota in Einstellungen

**Fertig, wenn:** Daten und Medien überstehen Reload und Offline-Start (E2E-Test).

## ✅ Etappe 3 – Erster Durchstich: offene Frage + Präsentation

- Quiz / Runde / offene Frage anlegen, bearbeiten, löschen
- Info-Texte (Quiz-Erklärung, Runden-Erklärung, Abschluss) mit einfachem Markdown
- Präsentation mit vollständigem Ablauf inkl. Auflösung pro Runde
- Navigation: Pfeiltasten/Klick/Clicker, Sprungliste (`Esc`), Vollbild (F11)
- 16:9-Layout, große Schrift, „Runde X · Frage Y/Z“

**Fertig, wenn:** ein Quiz aus offenen Fragen lässt sich vollständig am Beamer präsentieren.

## ✅ Etappe 4 – Multiple Choice

- 2–6 Optionen, genau eine richtig
- Auflösung: richtige Option hervorgehoben, falsche ausgegraut

## ✅ Etappe 5 – Bildfrage

- 1–6 Bilder, Raster, ab 2 Bildern Beschriftung a, b, c, …
- Pflicht-Antwort pro Bild; Auflösung zeigt Antwort unter jedem Bild

## ✅ Etappe 6 – Video- & Soundfrage

- Ein Medium pro Frage, manueller Start (Klick/Leertaste), wiederholbar
- Auflösung: Medium erneut abspielbar, Antwort darunter
- Formatprüfung; Warnung ab ~200 MB

## ✅ Etappe 7 – Verwaltungs-Komfort & Validierung

- Drag & Drop: Runden, Fragen, MC-Optionen, Bilder
- Frage duplizieren
- Validierung vor dem Präsentieren mit Problemliste und Sprung zum Feld

## ✅ Etappe 8 – Export / Import

- Quiz als `.zip` (JSON mit Schema-Version + Medien)
- Import legt immer eine Kopie mit neuen IDs an

## ✅ Etappe 9 – Feinschliff

- Update-Hinweis („Neue Version verfügbar“), nie während einer Präsentation
- Speicherstatus-Ansicht, Hinweise für Brave/Safari (SPEC §1)
- Durchgang durch die komplette Spec als Abnahme
