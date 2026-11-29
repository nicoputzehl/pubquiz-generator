import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scheduleUpdateChecks, UPDATE_CHECK_INTERVAL_MS } from './updateChecks';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('scheduleUpdateChecks', () => {
  it('fragt regelmäßig nach einer neuen Version, solange online', () => {
    const update = vi.fn(async () => {});
    let online = true;
    const stop = scheduleUpdateChecks({ update }, () => online);

    expect(update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
    expect(update).toHaveBeenCalledOnce();

    online = false;
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
    expect(update).toHaveBeenCalledOnce();

    online = true;
    stop();
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS * 3);
    expect(update).toHaveBeenCalledOnce();
  });

  it('verschluckt Fehler beim Prüfen (z. B. Server kurz weg)', async () => {
    const update = vi.fn(async () => {
      throw new Error('offline');
    });
    scheduleUpdateChecks({ update }, () => true);
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
    await Promise.resolve();
    expect(update).toHaveBeenCalledOnce();
  });
});
