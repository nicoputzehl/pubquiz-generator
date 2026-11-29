import { describe, expect, it } from 'vitest';
import { keyAction } from './keys';

const k = (key: string, mods: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean }> = {}) =>
  keyAction({ key, altKey: false, ctrlKey: false, metaKey: false, ...mods });

describe('keyAction', () => {
  it.each(['ArrowRight', 'ArrowDown', 'PageDown', 'Enter'])('%s → weiter', (key) => expect(k(key)).toBe('next'));
  it.each(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'])('%s → zurück', (key) => expect(k(key)).toBe('prev'));
  it.each(['Escape', 'g', 'G'])('%s → Sprungliste', (key) => expect(k(key)).toBe('jumpList'));
  it.each([' ', 'p', 'P'])('%o → Medium abspielen/pausieren (sonst weiter)', (key) => expect(k(key)).toBe('toggleMedia'));
  it.each(['r', 'R'])('%s → Medium von vorn', (key) => expect(k(key)).toBe('restartMedia'));

  it('Home/End/F', () => {
    expect(k('Home')).toBe('first');
    expect(k('End')).toBe('last');
    expect(k('f')).toBe('fullscreen');
  });

  it('fängt Browser-Kürzel nicht ab', () => {
    expect(k('ArrowLeft', { metaKey: true })).toBeNull();
    expect(k('f', { ctrlKey: true })).toBeNull();
    expect(k('r', { metaKey: true })).toBeNull(); // Cmd+R = neu laden
    expect(k('x')).toBeNull();
  });
});
