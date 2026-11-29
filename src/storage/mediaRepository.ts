import { MEDIA_REFERENCES_SQL } from './migrations';
import type { MediaStore } from './mediaStore';
import type { Database } from './types';

export type Media = {
  id: string;
  path: string;
  mime: string;
  size: number;
  originalName: string;
  createdAt: string;
};

type MediaRow = {
  id: string;
  path: string;
  mime: string;
  size: number;
  original_name: string;
  created_at: string;
};

const toMedia = (r: MediaRow): Media => ({
  id: r.id,
  path: r.path,
  mime: r.mime,
  size: r.size,
  originalName: r.original_name,
  createdAt: r.created_at,
});

export type MediaRepository = ReturnType<typeof createMediaRepository>;

/**
 * Hält Datei (OPFS) und Metadaten (SQLite) zusammen.
 * Reihenfolge beim Anlegen: erst Datei, dann Zeile – schlägt die Zeile fehl, wird die Datei entfernt.
 * So zeigt eine Zeile nie auf eine fehlende Datei.
 */
export function createMediaRepository(
  db: Database,
  store: MediaStore,
  deps: { uuid?: () => string; now?: () => Date } = {},
) {
  const uuid = deps.uuid ?? (() => crypto.randomUUID());
  const now = deps.now ?? (() => new Date());

  return {
    /** Kopiert die Datei in den App-Speicher und legt die Metadaten an. */
    async add(file: File): Promise<Media> {
      const id = uuid();
      const media: Media = {
        id,
        path: `media/${id}`,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        originalName: file.name,
        createdAt: now().toISOString(),
      };
      await store.write(media.path, file);
      try {
        await db.run(
          'INSERT INTO media (id, path, mime, size, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [media.id, media.path, media.mime, media.size, media.originalName, media.createdAt],
        );
      } catch (e) {
        await store.remove(media.path).catch(() => {});
        throw e;
      }
      return media;
    },

    async get(id: string): Promise<Media | undefined> {
      const [row] = await db.query<MediaRow>('SELECT * FROM media WHERE id = ?', [id]);
      return row && toMedia(row);
    },

    async list(): Promise<Media[]> {
      return (await db.query<MediaRow>('SELECT * FROM media ORDER BY created_at, id')).map(toMedia);
    },

    /** Liefert die gespeicherte Datei, z. B. für `URL.createObjectURL`. */
    async file(id: string): Promise<File> {
      const media = await this.get(id);
      if (!media) throw new Error(`Medium ${id} nicht gefunden`);
      return store.read(media.path);
    },

    /** Entfernt erst die Zeile, dann die Datei – eine verwaiste Datei ist harmloser als eine kaputte Zeile. */
    async remove(id: string): Promise<void> {
      const media = await this.get(id);
      if (!media) return;
      await db.run('DELETE FROM media WHERE id = ?', [id]);
      await store.remove(media.path);
    },

    /**
     * Löscht Medien, auf die nichts mehr verweist (z. B. nach Löschen einer Frage).
     * Gibt die Anzahl entfernter Medien zurück.
     */
    async removeUnreferenced(): Promise<number> {
      const orphans = await db.query<MediaRow>(`SELECT * FROM media WHERE id NOT IN (${MEDIA_REFERENCES_SQL})`);
      for (const row of orphans) {
        await db.run('DELETE FROM media WHERE id = ?', [row.id]);
        await store.remove(row.path).catch(() => {});
      }
      return orphans.length;
    },

    async totals(): Promise<{ count: number; bytes: number }> {
      const [r] = await db.query<{ count: number; bytes: number }>(
        'SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS bytes FROM media',
      );
      return { count: r.count, bytes: r.bytes };
    },
  };
}
