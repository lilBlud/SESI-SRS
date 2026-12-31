import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isChunkLoadError, reloadOnceForRecovery } from '../utils/chunkRecovery';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
}

describe('chunkRecovery', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', createMemoryStorage());
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('isChunkLoadError', () => {
    it('matches ChunkLoadError by name', () => {
      const err = new Error('Loading chunk 42 failed.');
      err.name = 'ChunkLoadError';
      expect(isChunkLoadError(err)).toBe(true);
    });

    it('matches Vite and browser dynamic import errors', () => {
      expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://sesi--srs.pages.dev/assets/LoginPage-abc.js'))).toBe(true);
      expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
      expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
      expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/index.css'))).toBe(true);
    });

    it('returns false for unrelated errors and empty values', () => {
      expect(isChunkLoadError(new TypeError('Cannot read properties of undefined'))).toBe(false);
      expect(isChunkLoadError(null)).toBe(false);
      expect(isChunkLoadError(undefined)).toBe(false);
    });
  });

  describe('reloadOnceForRecovery', () => {
    it('reloads once and blocks repeated reloads within cooldown', () => {
      const reloadFn = vi.fn();

      expect(reloadOnceForRecovery('test_reload_key', 15000, reloadFn)).toBe(true);
      expect(reloadFn).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(5000);
      expect(reloadOnceForRecovery('test_reload_key', 15000, reloadFn)).toBe(false);
      expect(reloadFn).toHaveBeenCalledTimes(1);
    });

    it('allows reload again after cooldown expires', () => {
      const reloadFn = vi.fn();

      expect(reloadOnceForRecovery('test_reload_key', 15000, reloadFn)).toBe(true);
      vi.advanceTimersByTime(15001);
      expect(reloadOnceForRecovery('test_reload_key', 15000, reloadFn)).toBe(true);
      expect(reloadFn).toHaveBeenCalledTimes(2);
    });
  });
});
