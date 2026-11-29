# Pubquiz Generator – Spezifikation (v1)

Stand: 2026-11-29. Ergebnis der Planungsrunde auf Basis von `IDEA.md`.

## 1. Plattform & Tech-Stack

- **Zielplattform:** nur Desktop – macOS und Windows.
- **App-Form:** installierbare **PWA** (Progressive Web App), läuft nach der Installation komplett offline.
  - Primär unterstützt: Chromium-Browser – Chrome, Edge, Brave („App installieren“).
    - Brave: für die App-Domain darf „Daten beim Beenden löschen“ nicht aktiv sein, sonst gehen Quiz-Daten verloren.
  - Safari auf macOS („Zum Dock hinzufügen“): unterstützt (Installation und `persist()` im Storage-Spike bestätigt).
    - Eine installierte Safari-App hat einen eigenen, vom normalen Safari-Tab getrennten Speicher – immer die installierte App nutzen.
  - **Hinweise in der App** (Etappe 9): Die Einstellungen zeigen unter „Hinweise zu diesem Browser“ alles, was für den erkannten Browser gilt. Brave erkennt die App an `navigator.brave`, eine installierte App an `display-mode: standalone`.
    - Brave: Warnung vor „Daten beim Beenden löschen“. Ob die Einstellung aktiv ist, kann die App nicht erkennen – daher immer.
    - Safari im Tab: bitte installieren, Speicher ist getrennt, Übertragen per Export/Import.
    - Installierte Safari-App: Hinweis auf den getrennten Speicher.
    - Chrome/Edge im Tab: Tipp zum Installieren.
    - Warnungen vor Datenverlust (Brave, Safari-Tab) erscheinen zusätzlich als Banner auf der Startseite, bis „Verstanden“ geklickt wird (gemerkt pro Browser).
- **Stack:** React + TypeScript + Vite, `vite-plugin-pwa` (Service Worker, Offline-Caching).
  - Kein React Native / Expo (keine Mobile-Zielplattform).
- **Hosting:** statisch auf GitHub Pages, Deployment per GitHub Action.
  - Feste Domain (idealerweise eigene Domain), da lokale Daten an den Origin gebunden sind – ein URL-Wechsel bedeutet leere Daten. Domain festlegen, bevor echte Daten angelegt werden.
    - Geplant: eine Subdomain von `nicoputzehl.de` (noch offen). Bis dahin läuft die App unter der GitHub-Pages-Standard-URL – dort nur Testdaten anlegen.
  - Keine Server-Logik, keine Datenübertragung, keine Accounts.
- **App-Updates:** Neue Version wird im Hintergrund geladen und nur nach Bestätigung aktiviert („Neue Version verfügbar – neu laden“). Dieser Hinweis wird während einer laufenden Präsentation nie angezeigt (erscheint danach). Neben dem Start prüft die App stündlich auf eine neue Version, solange sie online ist – eine installierte App bleibt oft lange offen. „Später“ blendet den Hinweis bis zum nächsten Start aus.
- **Sprache:** UI nur Deutsch. Alle UI-Texte zentral halten (z. B. ein Strings-Modul), damit Mehrsprachigkeit später nachrüstbar ist.

## 2. Speicherung

- **Metadaten:** SQLite-WASM (offizieller Build) mit OPFS (Origin Private File System).
- **Medien:** Beim Hinzufügen werden Dateien **in den App-Speicher (OPFS) kopiert**, nicht referenziert.
- **Persistenz:** `navigator.storage.persist()` anfordern; Status in den Einstellungen anzeigen.
- **Nur ein Fenster gleichzeitig:** Das VFS `opfs-sahpool` sperrt die Datenbank exklusiv. Ein zweites Fenster/Tab der App zeigt eine verständliche Meldung statt die Daten zu öffnen.
- **Privates Fenster:** Safari erlaubt dort kein OPFS → Hinweis „nicht unterstützt“.

### Technisch bestätigt (Storage-Spike, 2026-11-29)

Prototyp auf Branch `worktree-prototype-storage` (`prototypes/storage-spike/`).

- SQLite-WASM (`@sqlite.org/sqlite-wasm`) läuft in einem **Web Worker** mit dem VFS **`opfs-sahpool`** – benötigt keine COOP/COEP-Header (wichtig für GitHub Pages).
- Medien werden per Stream (`file.stream().pipeTo(handle.createWritable())`) nach OPFS kopiert, ohne die Datei in den RAM zu laden; 100 MB in ~0,1 s.
- Wiedergabe: `getFile()` aus OPFS → `URL.createObjectURL()` → `<video>`/`<audio>`/`<img>`.
- Vite: `optimizeDeps.exclude: ['@sqlite.org/sqlite-wasm']`, `worker.format: 'es'`; Workbox muss `*.wasm` precachen.
- Bestätigt in Chromium und WebKit: Init, Schreiben, Persistenz über Reload; Offline-Start in Chromium; Installation + `persist()` in Safari.
- Angenommen, nicht explizit gemessen: flüssige Wiedergabe sehr großer Videos (500 MB+) und Offline-Start der installierten Safari-App.
- **Datenmodell export-freundlich:**
  - UUIDs als IDs
  - relative Medienpfade
  - Schema-Version

### Export / Import (v1, minimal)

- Ein Quiz wird als `.zip` exportiert: JSON (inkl. Schema-Version) + Mediendateien.
- Import legt **immer eine Kopie** an (neue IDs), kein Zusammenführen/Überschreiben.

Umsetzung (Etappe 8):

- **Bedienung:** „Exportieren“ in der Quizliste und im Editor-Kopf, Dateiname = Quizname (`Kneipenquiz.zip`). „Quiz importieren“ auf der Startseite.
- **Aufbau des ZIP:** `quiz.json` + `media/<id>` je benutztem Medium (gemeinsam genutzte Medien nur einmal). Unkomprimiert („stored“) – Medien sind schon komprimiert, und große Videos werden so beim Export nicht in den RAM geladen. Archive bis 4 GB (kein ZIP64).
- **`quiz.json`:** `format: "pubquiz-generator"`, `schemaVersion` (= Datenbank-Schema), `exportedAt`, Quiz ohne IDs (Reihenfolge = Array-Reihenfolge), Fragen verweisen per relativem Pfad auf `media`; Medienliste mit MIME-Typ und Original-Dateiname.
- **Import:**
  - Auch Medien bekommen neue IDs und eigene Dateien – das importierte Quiz ist völlig unabhängig.
  - Der Titel bleibt unverändert; ein zweiter Import derselben Datei ergibt ein zweites Quiz gleichen Namens.
  - Unvollständige Entwürfe sind erlaubt (wie im Editor). Abgelehnt werden: keine ZIP-Datei, kein Quiz-Export, Export aus einer neueren App-Version (höhere Schema-Version), beschädigter Export (fehlende Datei, unbekannter Fragetyp, mehr als 6 Optionen/Bilder, mehrere richtige Optionen, Medium passt nicht zum Fragetyp).
  - Alles oder nichts: Schlägt der Import fehl, bleiben weder Quiz noch Mediendateien zurück.
  - Neu gepackte ZIPs (z. B. mit Finder/Explorer, „deflate“) werden ebenfalls gelesen.

## 3. Datenstruktur

```
Quiz
 ├─ Name
 ├─ Erklärung (optional, Markdown)
 ├─ Abschlusstext (Standard: „Danke fürs Mitspielen!“, überschreibbar, Markdown)
 └─ Runden (sortiert)
     ├─ Name
     ├─ Erklärung (optional, Markdown)
     └─ Fragen (sortiert)
```

Markdown: nur einfach – Absätze, **fett**, Listen. Info-Screens enthalten nur Text, keine Medien.

## 4. Fragetypen

Jede Frage hat einen **Pflicht-Fragetext**.

| Typ | Inhalt beim Stellen | Antwort (Pflicht) |
|---|---|---|
| Offen | nur Fragetext | Textantwort |
| Multiple Choice | 2–6 Optionen (a, b, c, …) | genau eine Option als richtig markiert (kein zusätzliches Antwortfeld) |
| Bild | 1–6 Bilder im Raster; ab 2 Bildern beschriftet a, b, c, … | eine Textantwort **pro Bild** |
| Video | ein Video | Textantwort |
| Sound | eine Audiodatei | Textantwort |

### Medien

- Formate (nur was Chrome/Edge nativ abspielen, keine Transkodierung):
  - Bilder: JPG, PNG, WebP, GIF
  - Audio: MP3, M4A, OGG, WAV
  - Video: MP4 (H.264), WebM
- Keine harte Größengrenze; Warnung ab ca. 200 MB pro Datei.
- Video/Sound: Wiedergabe **startet manuell** (Leertaste, `P` oder Klick auf den Player), beliebig wiederholbar (`R` = von vorn). Siehe §6 Steuerung.
- Kein Ausschnitt (Start-/Endzeit) in v1.

## 5. Quizverwaltung

- Quiz, Runden und Fragen anlegen, bearbeiten, löschen.
- Drag & Drop zum Umsortieren von Runden, Fragen, MC-Optionen und Bildern – per Maus am Griff (⠿) oder per Tastatur (Griff fokussieren, Leertaste, Pfeiltasten, Leertaste; Escape bricht ab). Verschieben zwischen Runden folgt nach v1.
- Frage duplizieren: Kopie direkt hinter dem Original, inkl. Optionen, Bildern und Antworten. Mediendateien werden nicht kopiert, sondern gemeinsam genutzt.
- Entwürfe sind jederzeit speicherbar, auch unvollständig.

### Validierung vor dem Präsentieren

Eine Präsentation lässt sich nur starten, wenn keine Fehler vorliegen, z. B.:

- Quiz ohne Runden / Runde ohne Fragen
- Frage ohne Fragetext oder ohne Pflicht-Antwort
- MC ohne markierte richtige Option oder mit < 2 Optionen
- Bild-/Video-/Soundfrage ohne Medium
- Bildfrage mit fehlender Antwort zu einem Bild

Probleme werden als Liste angezeigt, mit Sprung zum betroffenen Feld.

## 6. Präsentation

### Darstellung

- Gespiegelte Einzelansicht (Laptop am Beamer, alle sehen dasselbe). Keine getrennte Presenter-Ansicht in v1 – Screens aber so bauen, dass sie später möglich ist.
- Optimiert für 16:9-Vollbild, große Schrift.
- Fragescreens zeigen „Runde X · Frage Y/Z“.
- Festes, schlichtes Design; Farben als CSS-Variablen (Vorbereitung für Theming).
- Keine Punktestände.

### Ablauf

1. Start-Screen mit Quizname
2. Quiz-Erklärung (falls vorhanden)
3. Pro Runde:
   1. Screen mit Rundenname
   2. Runden-Erklärung (falls vorhanden)
   3. Alle Fragen der Runde (Aufbau je nach Fragetyp)
   4. Screen „Auflösung Runde X“
   5. Jede Frage der Runde erneut, zunächst ohne Antwort; ein Klick blendet die Antwort ein
      - MC: richtige Option hervorgehoben, falsche ausgegraut
      - Bild: Antwort unter dem jeweiligen Bild
      - Video/Sound: Medium erneut abspielbar, Antwort darunter
4. Abschluss-Screen

### Steuerung

- Vor/zurück jederzeit per Pfeiltasten, Enter, Klick oder Presenter-Clicker (PageUp/PageDown) – auch während der Auflösung.
- Leertaste: auf Folien ohne Medium „weiter“; auf Video-/Sound-Folien abspielen/pausieren (ebenso `P` oder Klick auf den Player). `R` spielt von vorn. Ein Klick neben den Player schaltet weiter.
- Sprungliste zu Runden/Fragen über `Esc` oder `G` (im Vollbild beendet der Browser mit `Esc` zuerst das Vollbild, daher `G` als Alternative).
- Vollbild per F11, Taste `F` oder Button in der Sprungliste.

## 7. Nach v1 (bewusst zurückgestellt)

- Fragetyp „Was haben diese Bilder gemeinsam?“ (eine Gesamtantwort für mehrere Bilder)
- Fragen zwischen Runden verschieben
- Quiz duplizieren (z. B. als Vorlage)
- Theming (Farben, Logo, Hintergrund pro Quiz)
- Medien-Ausschnitt (Start-/Endzeit) für Video/Sound
- Antwort-Medium (z. B. Bild bei der Auflösung)
- Getrennte Presenter-Ansicht
- Mehrsprachigkeit
- Komfortfunktionen für Import/Export (Zusammenführen, Überschreiben)
