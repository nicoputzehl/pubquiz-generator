// PROTOTYPE – Storage Spike. Beantwortet: Trägt SQLite-WASM + OPFS in einer installierten PWA?
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

// --- Worker-RPC ------------------------------------------------------------
const worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' });
let nextId = 1;
const pending = new Map<number, (m: any) => void>();
let dbInfo: any = null;
const dbInfoListeners: ((i: any) => void)[] = [];
worker.onmessage = (ev) => {
  const m = ev.data;
  if (m.id === 0) {
    dbInfo = m.info ?? { error: m.error };
    dbInfoListeners.forEach((l) => l(dbInfo));
    return;
  }
  pending.get(m.id)?.(m);
  pending.delete(m.id);
};
function sql(sql: string, bind?: unknown[]): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, (m) => (m.error ? reject(new Error(m.error)) : resolve(m.rows)));
    worker.postMessage({ id, sql, bind });
  });
}

// --- OPFS-Medien -----------------------------------------------------------
async function mediaDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('PROTOTYPE-media', { create: true });
}
async function copyToOpfs(file: File, id: string) {
  const dir = await mediaDir();
  const handle = await dir.getFileHandle(id, { create: true });
  const writable = await handle.createWritable();
  await file.stream().pipeTo(writable); // streamt, lädt nicht alles in den RAM
}
async function readFromOpfs(id: string): Promise<File> {
  const dir = await mediaDir();
  return (await dir.getFileHandle(id)).getFile();
}

type Row = { id: string; name: string; mime: string; size: number; path: string; created_at: string };

function fmtBytes(n?: number) {
  if (n == null) return '?';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(1)} ${u[i]}`;
}

function App() {
  const [info, setInfo] = useState<any>(dbInfo);
  const [rows, setRows] = useState<Row[]>([]);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [playing, setPlaying] = useState<{ url: string; mime: string; name: string; openMs: number } | null>(null);
  const [dropped, setDropped] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const add = (s: string) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${s}`, ...l].slice(0, 40));

  async function refresh() {
    setRows(await sql('SELECT * FROM media ORDER BY created_at DESC'));
    setPersisted(await navigator.storage.persisted());
    setEstimate(await navigator.storage.estimate());
  }

  useEffect(() => {
    if (!dbInfo) dbInfoListeners.push(setInfo);
    refresh().catch((e) => add(`Fehler: ${e}`));
  }, []);

  async function requestPersist() {
    const ok = await navigator.storage.persist();
    add(`persist() → ${ok}`);
    refresh();
  }

  async function onFiles(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files)) {
      const id = crypto.randomUUID();
      const t0 = performance.now();
      await copyToOpfs(f, id);
      const ms = performance.now() - t0;
      await sql('INSERT INTO media VALUES (?,?,?,?,?,?)', [id, f.name, f.type || 'application/octet-stream', f.size, `PROTOTYPE-media/${id}`, new Date().toISOString()]);
      add(`kopiert: ${f.name} (${fmtBytes(f.size)}) in ${Math.round(ms)} ms → ${fmtBytes(f.size / (ms / 1000))}/s`);
    }
    refresh();
  }

  async function open(r: Row) {
    if (playing) URL.revokeObjectURL(playing.url);
    const t0 = performance.now();
    const file = await readFromOpfs(r.id);
    const url = URL.createObjectURL(file);
    setPlaying({ url, mime: r.mime, name: r.name, openMs: Math.round(performance.now() - t0) });
    setDropped(null);
  }

  async function remove(r: Row) {
    const dir = await mediaDir();
    await dir.removeEntry(r.id).catch(() => {});
    await sql('DELETE FROM media WHERE id = ?', [r.id]);
    add(`gelöscht: ${r.name}`);
    refresh();
  }

  async function wipe() {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry('PROTOTYPE-media', { recursive: true }).catch(() => {});
    await sql('DELETE FROM media');
    add('alles gelöscht (Medien + Zeilen)');
    setPlaying(null);
    refresh();
  }

  // Ruckel-Messung beim Video
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const iv = setInterval(() => {
      const q = v.getVideoPlaybackQuality?.();
      if (q) setDropped(q.droppedVideoFrames / Math.max(1, q.totalVideoFrames));
    }, 1000);
    return () => clearInterval(iv);
  }, [playing]);

  const box: React.CSSProperties = { background: '#1c1c1c', padding: 12, borderRadius: 8, marginBottom: 12 };
  const ok = (b: boolean | null | undefined) => (b ? '✅' : b === false ? '❌' : '…');

  return (
    <div style={{ padding: 16, maxWidth: 1100, margin: '0 auto' }}>
      <h1 style={{ marginTop: 0 }}>⚠️ PROTOTYPE – Storage Spike</h1>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Status</h3>
        <div>{ok(!!info && !info.error)} SQLite: {info ? (info.error ?? `${info.sqliteVersion} · VFS ${info.vfs} · Init ${info.initMs} ms`) : 'lädt…'}</div>
        <div>{ok(standalone)} Als installierte App gestartet (display-mode: standalone): {String(standalone)}</div>
        <div>{ok(persisted)} Speicher persistent: {String(persisted)} <button onClick={requestPersist}>persist() anfordern</button></div>
        <div>Speicher: {fmtBytes(estimate?.usage)} belegt von {fmtBytes(estimate?.quota)} Quota</div>
        <div>Zeilen in SQLite: {rows.length}</div>
        <div style={{ opacity: 0.7, fontSize: 13 }}>UA: {navigator.userAgent}</div>
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Medien hinzufügen (werden nach OPFS kopiert)</h3>
        <input type="file" multiple accept="image/*,video/*,audio/*" onChange={(e) => onFiles(e.target.files)} />{' '}
        <button onClick={refresh}>neu lesen</button> <button onClick={wipe}>alles löschen</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div style={box}>
          <h3 style={{ marginTop: 0 }}>Zeilen (SQLite)</h3>
          {rows.map((r) => (
            <div key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #333' }}>
              <span style={{ flex: 1 }}>{r.name} <small style={{ opacity: 0.6 }}>{r.mime} · {fmtBytes(r.size)}</small></span>
              <button onClick={() => open(r)}>öffnen</button>
              <button onClick={() => remove(r)}>×</button>
            </div>
          ))}
          {rows.length === 0 && <div style={{ opacity: 0.6 }}>leer</div>}
        </div>

        <div style={box}>
          <h3 style={{ marginTop: 0 }}>Wiedergabe aus OPFS</h3>
          {playing ? (
            <>
              <div style={{ fontSize: 13, opacity: 0.8 }}>{playing.name} · Datei-Handle geöffnet in {playing.openMs} ms
                {dropped != null && ` · verworfene Frames: ${(dropped * 100).toFixed(2)} %`}</div>
              {playing.mime.startsWith('video') && <video ref={videoRef} src={playing.url} controls style={{ width: '100%' }} />}
              {playing.mime.startsWith('audio') && <audio src={playing.url} controls style={{ width: '100%' }} />}
              {playing.mime.startsWith('image') && <img src={playing.url} style={{ maxWidth: '100%' }} />}
            </>
          ) : <div style={{ opacity: 0.6 }}>nichts geöffnet</div>}
        </div>
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Log</h3>
        <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap' }}>{log.join('\n')}</pre>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
