/**
 * Unterstützte Medienformate (SPEC §4): nur was Chrome/Edge nativ abspielen, keine Transkodierung.
 * Erkennung über MIME-Typ, ersatzweise über die Dateiendung (manche Systeme liefern keinen Typ).
 */
export type MediaKind = 'image' | 'video' | 'sound';

type Format = { mimes: readonly string[]; extensions: Record<string, string> };

const FORMATS: Record<MediaKind, Format> = {
  image: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    extensions: { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' },
  },
  video: {
    mimes: ['video/mp4', 'video/webm'],
    extensions: { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm' },
  },
  sound: {
    mimes: ['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
    extensions: { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav' },
  },
};

/** Ab dieser Größe warnt der Editor (SPEC §4: Warnung ab ca. 200 MB). */
export const LARGE_FILE_BYTES = 200 * 1024 * 1024;

const extensionOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';

/** MIME-Typ einer Datei für diese Medienart – oder `null`, wenn das Format nicht unterstützt wird. */
export function detectMime(kind: MediaKind, file: { name: string; type: string }): string | null {
  const f = FORMATS[kind];
  if (file.type && f.mimes.includes(file.type)) return file.type;
  if (file.type && file.type !== 'application/octet-stream') return null; // eindeutig falscher Typ
  return f.extensions[extensionOf(file.name)] ?? null;
}

/**
 * Prüft die Datei und gibt sie mit korrektem MIME-Typ zurück (der Typ steuert später die Wiedergabe).
 * `null` = nicht unterstützt.
 */
export function normalizeMediaFile(kind: MediaKind, file: File): File | null {
  const mime = detectMime(kind, file);
  if (!mime) return null;
  return file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
}

/** Wert für `<input type="file" accept>`. */
export const acceptAttribute = (kind: MediaKind) =>
  [...FORMATS[kind].mimes, ...Object.keys(FORMATS[kind].extensions).map((e) => `.${e}`)].join(',');

export const isLargeFile = (bytes: number) => bytes >= LARGE_FILE_BYTES;
