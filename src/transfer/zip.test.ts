// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { crc32, readZip, writeZip, ZipError } from './zip';

const text = async (b: Blob) => new TextDecoder().decode(await b.arrayBuffer());

describe('crc32', () => {
  it('liefert die bekannte Prüfsumme', async () => {
    expect(await crc32(new Blob(['123456789']))).toBe(0xcbf43926);
    expect(await crc32(new Blob([]))).toBe(0);
  });

  it('rechnet über Häppchengrenzen hinweg gleich', async () => {
    const data = new Uint8Array(10_000).map((_, i) => (i * 31) % 256);
    expect(await crc32(new Blob([data]), 7)).toBe(await crc32(new Blob([data])));
  });
});

describe('writeZip / readZip', () => {
  it('schreibt Einträge und liest sie unverändert zurück', async () => {
    const bin = new Uint8Array([0, 1, 2, 255, 254]);
    const zip = await writeZip([
      { name: 'quiz.json', data: new Blob(['{"a":"Ä"}']) },
      { name: 'media/abc', data: new Blob([bin]) },
      { name: 'leer', data: new Blob([]) },
    ]);
    const entries = await readZip(zip);
    expect(entries.map((e) => [e.name, e.size])).toEqual([
      ['quiz.json', 10],
      ['media/abc', 5],
      ['leer', 0],
    ]);
    expect(await text(await entries[0].blob())).toBe('{"a":"Ä"}');
    expect(new Uint8Array(await (await entries[1].blob()).arrayBuffer())).toEqual(bin);
  });

  it('erzeugt ein Standard-ZIP (Signaturen, unkomprimiert, UTF-8-Namen)', async () => {
    const zip = new Uint8Array(await (await writeZip([{ name: 'ä.txt', data: new Blob(['hi']) }])).arrayBuffer());
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(6, true) & 0x0800).toBe(0x0800); // UTF-8-Flag
    expect(view.getUint16(8, true)).toBe(0); // stored
    expect(view.getUint32(14, true)).toBe(await crc32(new Blob(['hi'])));
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
  });

  it('liest deflate-komprimierte Einträge (z. B. aus einem anderen Packprogramm)', async () => {
    const raw = new Blob(['hallo hallo hallo hallo']);
    const deflated = await new Response(raw.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob();
    const zip = await writeZip([{ name: 'a.txt', data: deflated }]);
    // Methode im lokalen und zentralen Header auf 8 (deflate) und die echte Größe setzen
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const v = new DataView(bytes.buffer);
    v.setUint16(8, 8, true);
    v.setUint32(22, raw.size, true);
    const cd = v.getUint32(bytes.length - 6, true);
    v.setUint16(cd + 10, 8, true);
    v.setUint32(cd + 24, raw.size, true);
    const [entry] = await readZip(new Blob([bytes]));
    expect(entry.size).toBe(raw.size);
    expect(await text(await entry.blob())).toBe('hallo hallo hallo hallo');
  });

  it('lehnt Dateien ab, die kein ZIP sind', async () => {
    await expect(readZip(new Blob(['kein zip']))).rejects.toBeInstanceOf(ZipError);
    await expect(readZip(new Blob([]))).rejects.toBeInstanceOf(ZipError);
  });
});
