import { useEffect, useState } from 'react';
import type { MediaRepository } from './mediaRepository';
import { useStorage } from './StorageProvider';

/**
 * Blob-URLs für gespeicherte Medien, pro Medium einmal erzeugt und wiederverwendet –
 * so flackert nichts beim Wechsel zwischen Folien. Freigabe über {@link releaseMediaUrl}.
 */
const caches = new WeakMap<MediaRepository, Map<string, Promise<string>>>();

function cacheFor(media: MediaRepository) {
  let c = caches.get(media);
  if (!c) caches.set(media, (c = new Map()));
  return c;
}

export function getMediaUrl(media: MediaRepository, id: string): Promise<string> {
  const cache = cacheFor(media);
  let url = cache.get(id);
  if (!url) {
    url = media.file(id).then((f) => URL.createObjectURL(f));
    url.catch(() => cache.delete(id)); // bei Fehler später erneut versuchen
    cache.set(id, url);
  }
  return url;
}

export function releaseMediaUrl(media: MediaRepository, id: string) {
  const cache = cacheFor(media);
  const url = cache.get(id);
  cache.delete(id);
  void url?.then((u) => URL.revokeObjectURL(u)).catch(() => {});
}

/** URL eines Mediums für `<img src>` u. ä.; `undefined`, solange sie lädt. */
export function useMediaUrl(id: string | undefined): string | undefined {
  const { media } = useStorage();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!id) return;
    let alive = true;
    getMediaUrl(media, id).then(
      (u) => alive && setUrl(u),
      () => alive && setUrl(undefined),
    );
    return () => {
      alive = false;
    };
  }, [media, id]);
  return id ? url : undefined;
}
