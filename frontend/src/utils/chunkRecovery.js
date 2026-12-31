import { lazy } from 'react';

const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Unable to preload CSS/i,
];

export function isChunkLoadError(error) {
  if (!error) return false;
  if (error.name === 'ChunkLoadError') return true;
  const message = typeof error === 'string' ? error : error.message || '';
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function reloadOnceForRecovery(
  storageKey = 'sesi_chunk_reload_at',
  cooldownMs = 15000,
  reloadFn = () => window.location.reload(),
) {
  const now = Date.now();
  try {
    const last = Number(sessionStorage.getItem(storageKey) || 0);
    if (last && now - last < cooldownMs) {
      return false;
    }
    sessionStorage.setItem(storageKey, String(now));
  } catch {
    return false;
  }
  reloadFn();
  return true;
}

export function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch((error) => {
      if (isChunkLoadError(error) && reloadOnceForRecovery('sesi_chunk_reload_at')) {
        return new Promise(() => {});
      }
      throw error;
    }),
  );
}
