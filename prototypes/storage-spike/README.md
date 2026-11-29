# ⚠️ PROTOTYPE – Storage Spike (wegwerfen)

**Frage:** Trägt SQLite-WASM + OPFS in einer installierten PWA (SPEC.md Abschnitt 2)?

## Starten

```
cd prototypes/storage-spike
npm install
npm run spike      # baut, startet http://localhost:4173 und öffnet den Browser
```

Die Seite zeigt den Status (SQLite, installiert ja/nein, persist, Quota), lässt Medien nach OPFS kopieren,
schreibt pro Datei eine SQLite-Zeile und spielt Medien direkt aus OPFS ab (inkl. Anteil verworfener Video-Frames).

## Automatisch geprüft (Playwright, headless, 2026-11-29)

| Prüfung | Chromium | WebKit 26 (Safari-Engine) |
|---|---|---|
| SQLite 3.54.1 init mit VFS `opfs-sahpool` (ohne COOP/COEP) | ✅ ~85 ms | ✅ ~60 ms |
| 100-MB-Datei per Stream nach OPFS kopieren + Zeile schreiben | ✅ ~120 ms | ✅ ~75 ms |
| Nach Reload: Zeile + Datei byte-genau vorhanden | ✅ | ✅ |
| Offline-Neustart über Service Worker | ✅ | ❓ SW aktiv + kontrolliert Seite, Offline-Reload in Playwright-WebKit nicht testbar |
| `persist()` | headless immer `false` – nur im echten Browser aussagekräftig | – |

Build: WASM (879 KB) wird gebündelt und vom Service Worker vorab gecacht (12 Einträge, 1,5 MB).

## Manuell zu prüfen (echter Browser)

1. **Installieren:** Safari → Ablage → „Zum Dock hinzufügen“ (bzw. Chrome/Edge → „App installieren“).
   Status muss „Als installierte App gestartet: true“ zeigen.
2. **persist() anfordern** in der installierten App → Ergebnis notieren.
3. **Echtes großes Video** (z. B. 500 MB–1 GB MP4/H.264) hinzufügen, öffnen, abspielen, vor- und zurückspulen.
   „verworfene Frames“ sollte nahe 0 % bleiben.
4. **App schließen, WLAN aus, App wieder öffnen** → Zeilen und Medien müssen da sein.
5. Prüfen, ob die Daten in der installierten App und im normalen Browser-Tab **dieselben** sind
   (bei Safari-Dock-Apps ist der Speicher getrennt).
