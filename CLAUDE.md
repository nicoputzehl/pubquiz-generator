# Pubquiz Generator

Offline-PWA (React + TS + Vite, SQLite-WASM in OPFS) zum Erstellen und Präsentieren von Pubquiz. Kommunikation und UI auf Deutsch.

- `SPEC.md` ist die Wahrheit über das Verhalten. Abweichungen beim Bauen zuerst dort eintragen, dann umsetzen.
- `PLAN.md` listet die Etappen; erledigte tragen ✅. Die nächste offene Etappe ist der nächste Auftrag.
- `README.md` hat Befehle, Deployment und den späteren Domain-Umzug.

## Arbeitsweise pro Etappe

Der Nutzer schreibt „ist gemergt, weiter mit Etappe N“. Dann:

1. Branch `etappe-N-<kurzname>` von `origin/main` anlegen.
2. Test-first umsetzen; Abweichungen von der Spec in `SPEC.md` festhalten.
3. Sichtprüfung: Editor und Folien per Playwright-Screenshot ansehen (Tests prüfen kein Layout).
4. Fertig, wenn `npm run check` grün ist (Typecheck, Vitest, Playwright Chromium + WebKit, Build) und die Etappe in `PLAN.md` ✅ trägt.
5. Committen, pushen, PR-Link `https://github.com/nicoputzehl/pubquiz-generator/pull/new/<branch>` nennen. Kein `gh` installiert; der Nutzer merged selbst. CI-Status über die öffentliche GitHub-API (`/repos/nicoputzehl/pubquiz-generator/actions/runs`).

## Konventionen

- **Migrationen** (`src/storage/migrations.ts`) nur anhängen, nie bestehende ändern. Fragetypen ohne SQL-CHECK – die App validiert.
- **Neuer Medienverweis** (Tabelle/Spalte mit `media_id`) → in `MEDIA_REFERENCES_SQL` eintragen, sonst löscht `removeUnreferenced()` die Dateien beim nächsten Start. NULL-Werte dort ausschließen. Außerdem in Export/Import (`transfer/quizTransfer.ts`) aufnehmen.
- **Neuer Fragetyp** berührt: `quiz/model.ts` (inkl. `QuizContent`/`toQuizContent`), Migration, `quizRepository.ts` (inkl. `duplicateQuestion`, `createFromContent`), `validateQuiz.ts`, `transfer/quizTransfer.ts` (`parseManifest`), Editor-Komponente + `fieldIds`, `presentation/SlideView.tsx`, `strings/de.ts`.
- **Neue Quiz-Daten** (Spalte/Tabelle) müssen in `QuizContent` und damit in den Export. Ändert sich der Aufbau von `quiz.json`, Import älterer Exporte (`schemaVersion` < aktuell) weiter unterstützen.
- **UI-Texte** nur in `src/strings/de.ts`.
- **Editor-Felder** über `AutoSaveField` (speichert selbst, löst Neuladen für die Problemliste aus). Sprungziele der Validierung über `quiz/fieldIds.ts`.
- **Unit-/UI-Tests** laufen gegen echte In-Memory-SQLite (`memoryStorage()` in `src/test/fakeStorage.ts`), nicht gegen Mocks.

## E2E-Fallstricke

`e2e/fixtures.ts` ist absichtlich so gebaut (persistente Profile ohne `viewport`, OPFS-Reset vor jedem Test, `workers: 1`) – Playwright-WebKit braucht das für OPFS. Dazu:

- Offline-Reload mit Service Worker ist in Playwright-WebKit nicht testbar → dort `test.skip`.
- Nach optimistischen UI-Änderungen (Umsortieren) vor `page.reload()` auf den gespeicherten Stand warten.
- dnd-kit-Ziehen: Maus im Fenster halten und erst loslassen, wenn ein Nachbarelement ein `translate3d` ungleich 0 hat.
- Testmedien sind stumm (WebKit spielt Ton sonst über die Lautsprecher des Nutzers). Neu erzeugen mit `node scripts/make-media-fixtures.mjs`.
- Programmatischer Zugriff im E2E-Build: `window.__storage` (nur bei `VITE_E2E`).
