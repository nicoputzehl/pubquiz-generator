import { detectMime, type MediaKind } from '../quiz/mediaFormats';
import { MAX_IMAGES, MAX_OPTIONS, MIN_OPTIONS, toQuizContent, type QuestionType, type QuizContent } from '../quiz/model';
import { LATEST_SCHEMA_VERSION } from '../storage/migrations';
import type { Storage } from '../storage/StorageProvider';
import { readZip, writeZip, ZipError, type ZipEntry, type ZipInput } from './zip';

/**
 * Export/Import eines Quiz als `.zip` (SPEC §2):
 *
 *   quiz.json      – {@link ExportManifest}
 *   media/<id>     – Mediendateien, je eine pro benutztem Medium
 *
 * Fragen verweisen über den relativen Pfad (`media/<id>`) auf ihre Dateien.
 * Der Import legt immer eine Kopie mit neuen IDs an – auch für die Medien.
 */

export const EXPORT_FORMAT = 'pubquiz-generator';
const MANIFEST = 'quiz.json';

type ExportedQuestion = Omit<QuizContent['rounds'][number]['questions'][number], 'mediaId' | 'images'> & {
  media: string | null;
  images: { media: string; answer: string }[];
};

export type ExportManifest = {
  format: typeof EXPORT_FORMAT;
  /** Datenbank-Schema, mit dem exportiert wurde (`PRAGMA user_version`). */
  schemaVersion: number;
  exportedAt: string;
  quiz: Omit<QuizContent, 'rounds'> & {
    rounds: (Omit<QuizContent['rounds'][number], 'questions'> & { questions: ExportedQuestion[] })[];
  };
  media: { path: string; mime: string; originalName: string }[];
};

export class ImportError extends Error {
  constructor(
    readonly code: 'not-zip' | 'not-export' | 'newer-version' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'ImportError';
  }
}

/** Dateiname für den Download: Quizname ohne Zeichen, die Windows/macOS in Dateinamen verbieten. */
export function exportFileName(title: string): string {
  const name = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim();
  return `${name || 'Quiz'}.zip`;
}

/** Baut das Export-Archiv eines Quiz. Mediendateien werden nicht in den RAM kopiert. */
export async function exportQuiz(storage: Storage, quizId: string, now = new Date()): Promise<Blob> {
  const tree = await storage.quizzes.get(quizId);
  if (!tree) throw new Error(`Quiz ${quizId} nicht gefunden`);
  const content = toQuizContent(tree);

  // jedes Medium nur einmal, in Reihenfolge des ersten Auftretens
  const mediaIds = [
    ...new Set(content.rounds.flatMap((r) => r.questions.flatMap((q) => [...(q.mediaId ? [q.mediaId] : []), ...q.images.map((i) => i.mediaId)]))),
  ];
  const media = await Promise.all(
    mediaIds.map(async (id) => {
      const m = await storage.media.get(id);
      if (!m) throw new Error(`Medium ${id} nicht gefunden`);
      return m;
    }),
  );
  const pathOf = new Map(media.map((m) => [m.id, m.path]));

  const manifest: ExportManifest = {
    format: EXPORT_FORMAT,
    schemaVersion: LATEST_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    quiz: {
      title: content.title,
      intro: content.intro,
      outro: content.outro,
      rounds: content.rounds.map((r) => ({
        title: r.title,
        intro: r.intro,
        questions: r.questions.map(({ mediaId, images, ...q }) => ({
          ...q,
          media: mediaId ? pathOf.get(mediaId)! : null,
          images: images.map((i) => ({ media: pathOf.get(i.mediaId)!, answer: i.answer })),
        })),
      })),
    },
    media: media.map((m) => ({ path: m.path, mime: m.mime, originalName: m.originalName })),
  };

  const entries: ZipInput[] = [
    { name: MANIFEST, data: new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }) },
    ...(await Promise.all(media.map(async (m) => ({ name: m.path, data: await storage.media.file(m.id) })))),
  ];
  return writeZip(entries, now);
}

/** Liest einen Export und legt das Quiz als neue Kopie an. Gibt die neue Quiz-ID zurück. */
export async function importQuiz(storage: Storage, file: Blob): Promise<string> {
  let entries: ZipEntry[];
  try {
    entries = await readZip(file);
  } catch (e) {
    if (e instanceof ZipError) throw new ImportError('not-zip', e.message);
    throw e;
  }
  const byName = new Map(entries.map((e) => [e.name, e]));

  const manifestEntry = byName.get(MANIFEST);
  if (!manifestEntry) throw new ImportError('not-export', `${MANIFEST} fehlt.`);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(await (await manifestEntry.blob()).arrayBuffer()));
  } catch {
    throw new ImportError('not-export', `${MANIFEST} ist kein gültiges JSON.`);
  }
  const manifest = parseManifest(json);
  for (const m of manifest.media) {
    if (!byName.has(m.path)) throw new ImportError('invalid', `Datei ${m.path} fehlt im Archiv.`);
  }

  // Erst alle Medien kopieren, dann das Quiz in einer Transaktion anlegen.
  // Schlägt etwas fehl, werden genau die neu angelegten Medien wieder entfernt.
  const added: string[] = [];
  try {
    const newId = new Map<string, string>();
    for (const m of manifest.media) {
      const blob = await byName.get(m.path)!.blob();
      const media = await storage.media.add(new File([blob], m.originalName, { type: m.mime }));
      added.push(media.id);
      newId.set(m.path, media.id);
    }
    const content: QuizContent = {
      ...manifest.quiz,
      rounds: manifest.quiz.rounds.map((r) => ({
        ...r,
        questions: r.questions.map(({ media, images, ...q }) => ({
          ...q,
          mediaId: media ? newId.get(media)! : null,
          images: images.map((i) => ({ mediaId: newId.get(i.media)!, answer: i.answer })),
        })),
      })),
    };
    return (await storage.quizzes.createFromContent(content)).id;
  } catch (e) {
    for (const id of added) await storage.media.remove(id).catch(() => {});
    throw e;
  }
}

// ——— Prüfung des Manifests ———

const QUESTION_TYPES: readonly QuestionType[] = ['open', 'choice', 'image', 'video', 'sound'];
const KIND: Partial<Record<QuestionType, MediaKind>> = { image: 'image', video: 'video', sound: 'sound' };

type Obj = Record<string, unknown>;
const invalid = (what: string) => new ImportError('invalid', `Ungültiger Export: ${what}.`);
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown, what: string): Obj => {
  if (!isObj(v)) throw invalid(what);
  return v;
};
const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string') throw invalid(what);
  return v;
};
const arr = (v: unknown, what: string): unknown[] => {
  if (!Array.isArray(v)) throw invalid(what);
  return v;
};

/**
 * Prüft Aufbau und strukturelle Regeln (Fragetyp, Optionen, Bilder, Medienformate).
 * Unvollständige Entwürfe (leere Texte, keine richtige Option) sind erlaubt – wie im Editor.
 */
export function parseManifest(json: unknown): ExportManifest {
  if (!isObj(json) || json.format !== EXPORT_FORMAT) throw new ImportError('not-export', 'Kein Quiz-Export.');
  const version = json.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw invalid('Schema-Version');
  if (version > LATEST_SCHEMA_VERSION) {
    throw new ImportError('newer-version', `Export mit Schema ${version}, unterstützt bis ${LATEST_SCHEMA_VERSION}.`);
  }

  const mime = new Map<string, { mime: string; originalName: string }>();
  const media = arr(json.media, 'Medienliste').map((v) => {
    const m = obj(v, 'Medium');
    const path = str(m.path, 'Medienpfad');
    if (!/^media\/[^/]+$/.test(path) || mime.has(path)) throw invalid(`Medienpfad ${path}`);
    const entry = { path, mime: str(m.mime, 'MIME-Typ'), originalName: str(m.originalName, 'Dateiname') };
    mime.set(path, entry);
    return entry;
  });

  /** Verweis prüfen: Medium muss existieren und zum Fragetyp passen. Normalisiert den MIME-Typ. */
  const ref = (v: unknown, kind: MediaKind): string => {
    const path = str(v, 'Medienverweis');
    const m = mime.get(path);
    if (!m) throw invalid(`Medium ${path} fehlt in der Medienliste`);
    const detected = detectMime(kind, { name: m.originalName, type: m.mime });
    if (!detected) throw invalid(`${m.originalName} passt nicht zum Fragetyp`);
    m.mime = detected;
    return path;
  };

  const q = obj(json.quiz, 'Quiz');
  const outro = q.outro === null ? null : str(q.outro, 'Abschlusstext');
  const rounds = arr(q.rounds, 'Runden').map((rv) => {
    const r = obj(rv, 'Runde');
    const questions = arr(r.questions, 'Fragen').map((xv): ExportedQuestion => {
      const x = obj(xv, 'Frage');
      const type = x.type as QuestionType;
      if (!QUESTION_TYPES.includes(type)) throw invalid(`Fragetyp ${String(x.type)}`);
      const kind = KIND[type];

      const options = arr(x.options, 'Optionen').map((ov) => {
        const o = obj(ov, 'Option');
        if (typeof o.correct !== 'boolean') throw invalid('Option');
        return { text: str(o.text, 'Optionstext'), correct: o.correct };
      });
      if (type === 'choice') {
        if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) throw invalid('Anzahl der Optionen');
        if (options.filter((o) => o.correct).length > 1) throw invalid('mehrere richtige Optionen');
      } else if (options.length > 0) throw invalid('Optionen bei einer Frage ohne Multiple Choice');

      const images = arr(x.images, 'Bilder').map((iv) => {
        const i = obj(iv, 'Bild');
        return { media: ref(i.media, 'image'), answer: str(i.answer, 'Bildantwort') };
      });
      if (images.length > (type === 'image' ? MAX_IMAGES : 0)) throw invalid('Anzahl der Bilder');

      let mediaRef: string | null = null;
      if (x.media !== null && x.media !== undefined) {
        if (type !== 'video' && type !== 'sound') throw invalid('Medium bei einer Frage ohne Video/Sound');
        mediaRef = ref(x.media, kind!);
      }
      return { type, text: str(x.text, 'Fragetext'), answer: str(x.answer, 'Antwort'), media: mediaRef, options, images };
    });
    return { title: str(r.title, 'Rundenname'), intro: str(r.intro, 'Rundenerklärung'), questions };
  });

  return {
    format: EXPORT_FORMAT,
    schemaVersion: version,
    exportedAt: typeof json.exportedAt === 'string' ? json.exportedAt : '',
    quiz: { title: str(q.title, 'Titel'), intro: str(q.intro, 'Erklärung'), outro, rounds },
    // nur benutzte Medien übernehmen
    media: media.filter((m) =>
      rounds.some((r) => r.questions.some((x) => x.media === m.path || x.images.some((i) => i.media === m.path))),
    ),
  };
}
