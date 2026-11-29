// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { createMediaRepository, type MediaRepository } from './mediaRepository';
import { createMemoryMediaStore, type MediaStore } from './mediaStore';
import { createMemoryDatabase } from './memoryDatabase';
import type { Database } from './types';

let db: Database;
let store: ReturnType<typeof createMemoryMediaStore>;
let repo: MediaRepository;
let n = 0;

const fixedDeps = { uuid: () => `id-${++n}`, now: () => new Date('2026-11-29T12:00:00Z') };
const file = (name = 'bild.png', content = 'PNGDATA', type = 'image/png') => new File([content], name, { type });

beforeEach(async () => {
  n = 0;
  db = await createMemoryDatabase();
  store = createMemoryMediaStore();
  repo = createMediaRepository(db, store, fixedDeps);
});

describe('MediaRepository', () => {
  it('kopiert die Datei unter relativem Pfad und speichert die Metadaten', async () => {
    const media = await repo.add(file());
    expect(media).toEqual({
      id: 'id-1',
      path: 'media/id-1',
      mime: 'image/png',
      size: 7,
      originalName: 'bild.png',
      createdAt: '2026-11-29T12:00:00.000Z',
    });
    expect(store.paths()).toEqual(['media/id-1']);
    expect(await repo.get('id-1')).toEqual(media);
  });

  it('liefert die gespeicherte Datei byte-genau zurück', async () => {
    const { id } = await repo.add(file('a.mp3', 'AUDIO-BYTES', 'audio/mpeg'));
    const f = await repo.file(id);
    expect(await f.text()).toBe('AUDIO-BYTES');
    expect(f.type).toBe('audio/mpeg');
  });

  it('setzt einen Fallback-Typ, wenn der Browser keinen liefert', async () => {
    const media = await repo.add(new File(['x'], 'unbekannt'));
    expect(media.mime).toBe('application/octet-stream');
  });

  it('entfernt Zeile und Datei', async () => {
    const { id } = await repo.add(file());
    await repo.remove(id);
    expect(await repo.get(id)).toBeUndefined();
    expect(store.paths()).toEqual([]);
  });

  it('legt keine Zeile an, wenn das Kopieren der Datei scheitert', async () => {
    const failing: MediaStore = { ...store, write: async () => Promise.reject(new Error('Speicher voll')) };
    const r = createMediaRepository(db, failing, fixedDeps);
    await expect(r.add(file())).rejects.toThrow('Speicher voll');
    expect(await r.list()).toEqual([]);
  });

  it('räumt die Datei weg, wenn die Zeile nicht geschrieben werden kann', async () => {
    const brokenDb: Database = { ...db, run: async () => Promise.reject(new Error('DB kaputt')) };
    const r = createMediaRepository(brokenDb, store, fixedDeps);
    await expect(r.add(file())).rejects.toThrow('DB kaputt');
    expect(store.paths()).toEqual([]);
  });

  it('zählt Anzahl und Gesamtgröße', async () => {
    expect(await repo.totals()).toEqual({ count: 0, bytes: 0 });
    await repo.add(file('a', '12345'));
    await repo.add(file('b', '123'));
    expect(await repo.totals()).toEqual({ count: 2, bytes: 8 });
    expect((await repo.list()).map((m) => m.originalName)).toEqual(['a', 'b']);
  });
});
