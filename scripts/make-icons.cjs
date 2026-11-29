// Platzhalter-Icons: erzeugt einfarbige PNG-Icons ohne Abhängigkeiten (für PWA-Installierbarkeit)
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const table = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c >>> 0;
}
function crc(buf) {
  let r = ~0;
  for (const x of buf) r = table[(r ^ x) & 255] ^ (r >>> 8);
  return ~r >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}

const outDir = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });
for (const s of [192, 512]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(s, 0);
  ihdr.writeUInt32BE(s, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + s * 3);
  for (let x = 0; x < s; x++) {
    row[1 + x * 3] = 230;
    row[2 + x * 3] = 120;
    row[3 + x * 3] = 30;
  }
  const raw = Buffer.concat(Array(s).fill(row));
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(path.join(outDir, `icon-${s}.png`), png);
}
console.log('icons written');
