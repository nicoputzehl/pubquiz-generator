import { describe, expect, it } from 'vitest';
import { classifyStorageError } from './classifyStorageError';
import { StorageError } from './types';

const err = (message: string, name = 'Error') => Object.assign(new Error(message), { name });

describe('classifyStorageError', () => {
  it('übernimmt den Code eines StorageError', () => {
    expect(classifyStorageError(new StorageError('newer-schema', 'x'))).toBe('newer-schema');
  });

  it.each([
    [err('Access Handles cannot be created if there is another open Access Handle', 'NoModificationAllowedError')],
    [err('NoModificationAllowedError: file is locked')],
    [err('The object is in an invalid state.', 'InvalidStateError')],
    [err('The object is in an invalid state.')], // WebKit überträgt den Namen nicht immer aus dem Worker
  ])('erkennt ein zweites Fenster: %s', (e) => {
    expect(classifyStorageError(e)).toBe('locked');
  });

  it.each([
    [err('The operation failed for an unknown transient reason (e.g. out of memory).', 'UnknownError')],
    [err('SecurityError: getDirectory not allowed')],
    [err('OPFS not supported')],
  ])('erkennt fehlende Unterstützung (z. B. privates Fenster): %s', (e) => {
    expect(classifyStorageError(e)).toBe('unsupported');
  });

  it('fällt sonst auf „unknown“ zurück', () => {
    expect(classifyStorageError(err('boom'))).toBe('unknown');
    expect(classifyStorageError('string')).toBe('unknown');
  });
});
