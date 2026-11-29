import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => cleanup());

// jsdom kennt keine Blob-URLs
let blobCounter = 0;
URL.createObjectURL ??= () => `blob:test/${++blobCounter}`;
URL.revokeObjectURL ??= () => {};
