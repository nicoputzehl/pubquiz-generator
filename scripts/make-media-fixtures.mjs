// Erzeugt kleine Testmedien für die E2E-Tests (ohne ffmpeg):
//   e2e/media/ton.wav   – 1 s Stille, direkt als PCM geschrieben
//   e2e/media/clip.webm – ~1,5 s Canvas-Animation, aufgenommen per MediaRecorder in Chromium
//   e2e/media/clip.mp4  – dasselbe als MP4 (H.264), falls der Browser MP4 aufnehmen kann
// Aufruf: node scripts/make-media-fixtures.mjs
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const outDir = path.join(import.meta.dirname, '..', 'e2e', 'media');
fs.mkdirSync(outDir, { recursive: true });

// --- WAV -------------------------------------------------------------------
{
  const rate = 8000;
  const samples = rate; // 1 s
  const data = Buffer.alloc(samples * 2);
  // Stille (Amplitude 0): Die Tests prüfen Wiedergabezeit und Ende – hörbar muss nichts sein,
  // sonst tutet es bei jedem Testlauf aus den Lautsprechern.
  for (let i = 0; i < samples; i++) data.writeInt16LE(0, i * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt-Chunk-Größe
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28); // Byterate
  header.writeUInt16LE(2, 32); // Blockalign
  header.writeUInt16LE(16, 34); // Bits pro Sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(outDir, 'ton.wav'), Buffer.concat([header, data]));
  console.log('ton.wav geschrieben');
}

// --- Video über MediaRecorder ------------------------------------------------
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas width="320" height="180"></canvas>');
for (const [name, mime] of [
  ['clip.webm', 'video/webm;codecs=vp8'],
  ['clip.mp4', 'video/mp4;codecs=avc1'],
]) {
  const b64 = await page.evaluate(async (mime) => {
    if (!MediaRecorder.isTypeSupported(mime)) return null;
    const canvas = document.querySelector('canvas');
    const g = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 200_000 });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    rec.start(100);
    const t0 = performance.now();
    await new Promise((resolve) => {
      const frame = () => {
        const t = (performance.now() - t0) / 1000;
        g.fillStyle = `hsl(${(t * 240) % 360} 70% 45%)`;
        g.fillRect(0, 0, 320, 180);
        g.fillStyle = '#fff';
        g.font = 'bold 48px sans-serif';
        g.fillText(t.toFixed(1) + ' s', 90, 110);
        if (t < 1.5) requestAnimationFrame(frame);
        else resolve();
      };
      frame();
    });
    rec.stop();
    await done;
    const buf = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
    return btoa(s);
  }, mime);
  if (!b64) {
    console.log(`${name}: ${mime} wird von diesem Chromium nicht aufgenommen – übersprungen`);
    continue;
  }
  fs.writeFileSync(path.join(outDir, name), Buffer.from(b64, 'base64'));
  console.log(`${name} geschrieben`);
}
await browser.close();
