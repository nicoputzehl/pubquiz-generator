/**
 * Ablage der Mediendateien. Pfade sind relativ (z. B. "media/<uuid>"), damit sie
 * unverändert in Exporte wandern können (SPEC §2).
 */
export interface MediaStore {
  write(path: string, file: Blob): Promise<void>;
  read(path: string): Promise<File>;
  remove(path: string): Promise<void>;
}

/** OPFS-Implementierung: kopiert per Stream, ohne die Datei in den RAM zu laden. */
export function createOpfsMediaStore(): MediaStore {
  async function resolve(path: string, create: boolean) {
    const parts = path.split('/');
    const name = parts.pop()!;
    let dir = await navigator.storage.getDirectory();
    for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
    return { dir, name };
  }

  return {
    async write(path, file) {
      const { dir, name } = await resolve(path, true);
      const handle = await dir.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await file.stream().pipeTo(writable);
    },
    async read(path) {
      const { dir, name } = await resolve(path, false);
      return (await dir.getFileHandle(name)).getFile();
    },
    async remove(path) {
      try {
        const { dir, name } = await resolve(path, false);
        await dir.removeEntry(name);
      } catch (e) {
        if ((e as DOMException)?.name !== 'NotFoundError') throw e;
      }
    },
  };
}

/** In-Memory-Implementierung für Tests. */
export function createMemoryMediaStore(): MediaStore & { paths(): string[] } {
  const files = new Map<string, File>();
  return {
    async write(path, blob) {
      files.set(path, new File([await blob.arrayBuffer()], path.split('/').pop()!, { type: blob.type }));
    },
    async read(path) {
      const f = files.get(path);
      if (!f) throw new DOMException(`${path} nicht gefunden`, 'NotFoundError');
      return f;
    },
    async remove(path) {
      files.delete(path);
    },
    paths: () => [...files.keys()],
  };
}
