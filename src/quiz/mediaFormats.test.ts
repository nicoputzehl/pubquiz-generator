import { describe, expect, it } from 'vitest';
import { acceptAttribute, detectMime, isLargeFile, normalizeMediaFile } from './mediaFormats';

const f = (name: string, type = '') => ({ name, type });

describe('Medienformate', () => {
  it.each([
    ['image', f('a.png', 'image/png'), 'image/png'],
    ['image', f('a.JPG'), 'image/jpeg'],
    ['video', f('clip.mp4', 'video/mp4'), 'video/mp4'],
    ['video', f('clip.webm'), 'video/webm'],
    ['sound', f('song.mp3', 'audio/mpeg'), 'audio/mpeg'],
    ['sound', f('song.m4a', 'audio/x-m4a'), 'audio/x-m4a'],
    ['sound', f('song.m4a'), 'audio/mp4'],
    ['sound', f('ton.wav', 'application/octet-stream'), 'audio/wav'],
    ['sound', f('ton.ogg'), 'audio/ogg'],
  ] as const)('%s: %o → %s', (kind, file, mime) => {
    expect(detectMime(kind, file)).toBe(mime);
  });

  it.each([
    ['video', f('film.mov', 'video/quicktime')],
    ['video', f('film.avi')],
    ['sound', f('song.flac', 'audio/flac')],
    ['sound', f('clip.mp4', 'video/mp4')], // Video ist kein Sound
    ['image', f('bild.heic', 'image/heic')],
    ['video', f('ohne-endung')],
  ] as const)('lehnt ab: %s %o', (kind, file) => {
    expect(detectMime(kind, file)).toBeNull();
  });

  it('setzt fehlende MIME-Typen anhand der Endung', () => {
    const file = normalizeMediaFile('sound', new File(['x'], 'ton.wav'));
    expect(file?.type).toBe('audio/wav');
    expect(file?.name).toBe('ton.wav');
    expect(normalizeMediaFile('sound', new File(['x'], 'ton.flac'))).toBeNull();
  });

  it('warnt ab 200 MB', () => {
    expect(isLargeFile(200 * 1024 * 1024 - 1)).toBe(false);
    expect(isLargeFile(200 * 1024 * 1024)).toBe(true);
  });

  it('accept-Attribut enthält Typen und Endungen', () => {
    expect(acceptAttribute('video')).toBe('video/mp4,video/webm,.mp4,.m4v,.webm');
  });
});
