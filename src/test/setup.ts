import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());

// jsdom spielt keine Medien ab: play/pause simulieren (inkl. Events), damit Player-Logik testbar ist
type FakeMedia = HTMLMediaElement & { _paused?: boolean; _time?: number };
if (typeof HTMLMediaElement !== 'undefined') fakeMediaPlayback();

function fakeMediaPlayback() {
Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
  configurable: true,
  get(this: FakeMedia) {
    return this._paused ?? true;
  },
});
Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
  configurable: true,
  get(this: FakeMedia) {
    return this._time ?? 0;
  },
  set(this: FakeMedia, v: number) {
    this._time = v;
  },
});
HTMLMediaElement.prototype.play = function (this: FakeMedia) {
  this._paused = false;
  this.dispatchEvent(new Event('play'));
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = function (this: FakeMedia) {
  this._paused = true;
  this.dispatchEvent(new Event('pause'));
};
}

// jsdom kennt keine Blob-URLs
let blobCounter = 0;
URL.createObjectURL ??= () => `blob:test/${++blobCounter}`;
URL.revokeObjectURL ??= () => {};
