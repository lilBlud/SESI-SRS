import { IS_LOCAL_SSMS } from './apiConfig';

/**
 * Edge-cached public API (`/api/public/*`) runs on Cloudflare Pages / Workers.
 * Disabled locally so dev/SSMS flows continue hitting their configured provider.
 */
export function isEdgeCacheEnabled() {
  if (IS_LOCAL_SSMS || typeof window === 'undefined') return false;
  const host = window.location?.hostname || '';
  return host.endsWith('.pages.dev') || host.endsWith('.workers.dev');
}

/**
 * Fetch JSON from a same-origin Cloudflare Pages Function with timeout and
 * safe `null` fallback so callers transparently degrade to direct Supabase SDK.
 */
export async function fetchEdgeJson(path, { force = false, timeoutMs = 6000 } = {}) {
  if (typeof fetch !== 'function') return null;

  const sep = path.includes('?') ? '&' : '?';
  const targetUrl = force ? `${path}${sep}bust=${Date.now()}` : path;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers?.get?.('content-type') || '';
    if (contentType && !contentType.includes('application/json')) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
