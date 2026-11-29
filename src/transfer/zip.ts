/**
 * Minimales ZIP (PKZIP 2.0) für Quiz-Exporte.
 *
 * - Schreiben: nur unkomprimiert („stored“). Medien sind ohnehin komprimiert, und das Archiv
 *   entsteht als `Blob` aus Teil-Blobs – Mediendateien aus OPFS werden dabei nie ganz in den RAM geladen.
 * - Lesen: „stored“ und „deflate“ (falls ein Export mit einem anderen Programm neu gepackt wurde).
 * - Kein ZIP64: Archive bis 4 GB.
 */

export type ZipInput = { name: string; data: Blob };

export type ZipEntry = {
  name: string;
  /** Unkomprimierte Größe in Bytes. */
  size: number;
  /** Inhalt des Eintrags (bei „stored“ ein Ausschnitt der Archivdatei, ohne Kopie). */
  blob(): Promise<Blob>;
};

export class ZipError extends Error {
  constructor(
    readonly code: 'invalid' | 'unsupported' | 'too-large',
    message: string,
  ) {
    super(message);
    this.name = 'ZipError';
  }
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8 = 0x0800;
const MAX = 0xffffffff;
const CHUNK = 4 * 1024 * 1024;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 eines Blobs, häppchenweise gelesen (große Videos landen nicht komplett im RAM). */
export async function crc32(blob: Blob, chunkSize = CHUNK): Promise<number> {
  let c = 0xffffffff;
  for (let pos = 0; pos < blob.size; pos += chunkSize) {
    const bytes = new Uint8Array(await blob.slice(pos, pos + chunkSize).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** DOS-Datum/-Zeit für die Header. */
function dosDateTime(d: Date) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/** Baut ein ZIP-Archiv. Liest jede Datei einmal für die Prüfsumme. */
export async function writeZip(inputs: ZipInput[], now = new Date()): Promise<Blob> {
  const enc = new TextEncoder();
  const { time, date } = dosDateTime(now);
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const input of inputs) {
    const name = enc.encode(input.name) as Uint8Array<ArrayBuffer>;
    const size = input.data.size;
    const crc = await crc32(input.data);
    if (offset + 30 + name.length + size > MAX) throw new ZipError('too-large', 'Export größer als 4 GB.');

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, LOCAL, true);
    lv.setUint16(4, 20, true); // benötigte Version 2.0
    lv.setUint16(6, UTF8, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);

    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, CENTRAL, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, UTF8, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true);
    // Extra, Kommentar, Disk, Attribute: 0
    cv.setUint32(42, offset, true);
    cd.set(name, 46);
    central.push(cd);

    parts.push(local, input.data);
    offset += local.length + size;
  }

  const cdSize = central.reduce((n, c) => n + c.length, 0);
  if (offset + cdSize + 22 > MAX) throw new ZipError('too-large', 'Export größer als 4 GB.');
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, END, true);
  ev.setUint16(8, inputs.length, true);
  ev.setUint16(10, inputs.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

const bytesOf = async (blob: Blob, start: number, end: number) => new DataView(await blob.slice(start, end).arrayBuffer());

/** Liest das Inhaltsverzeichnis eines ZIP-Archivs. Inhalte werden erst bei `blob()` gelesen. */
export async function readZip(zip: Blob): Promise<ZipEntry[]> {
  const invalid = () => new ZipError('invalid', 'Keine gültige ZIP-Datei.');
  if (zip.size < 22) throw invalid();

  // Ende-Eintrag suchen: steht in den letzten 22 Bytes + höchstens 64 KB Kommentar
  const tailStart = Math.max(0, zip.size - 22 - 0xffff);
  const tail = await bytesOf(zip, tailStart, zip.size);
  let endPos = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === END) {
      endPos = i;
      break;
    }
  }
  if (endPos < 0) throw invalid();
  const count = tail.getUint16(endPos + 10, true);
  const cdSize = tail.getUint32(endPos + 12, true);
  const cdOffset = tail.getUint32(endPos + 16, true);
  if (cdOffset === MAX || count === 0xffff) throw new ZipError('unsupported', 'ZIP64 wird nicht unterstützt.');
  if (cdOffset + cdSize > zip.size) throw invalid();

  const cd = await bytesOf(zip, cdOffset, cdOffset + cdSize);
  const dec = new TextDecoder();
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== CENTRAL) throw invalid();
    const flags = cd.getUint16(p + 8, true);
    const method = cd.getUint16(p + 10, true);
    const compSize = cd.getUint32(p + 20, true);
    const size = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    const localOffset = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    p += 46 + nameLen + extraLen + commentLen;

    if (flags & 0x1) throw new ZipError('unsupported', 'Verschlüsselte ZIP-Dateien werden nicht unterstützt.');
    if (method !== 0 && method !== 8) throw new ZipError('unsupported', `Kompressionsverfahren ${method} wird nicht unterstützt.`);

    entries.push({
      name,
      size,
      async blob() {
        const local = await bytesOf(zip, localOffset, localOffset + 30);
        if (local.byteLength < 30 || local.getUint32(0, true) !== LOCAL) throw invalid();
        const start = localOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        if (start + compSize > zip.size) throw invalid();
        const data = zip.slice(start, start + compSize);
        if (method === 0) return data;
        return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      },
    });
  }
  return entries;
}
