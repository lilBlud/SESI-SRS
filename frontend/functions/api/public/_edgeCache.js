/**
 * Shared edge-caching, thundering-herd coalescing, and poster-rewrite helpers
 * for Cloudflare Pages Functions under /api/public/*.
 *
 * Prefixed with `_` so Cloudflare Pages does not expose this file as a route.
 */

const inFlight = new Map();
const DATA_URI_RE = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s;

export function getSupabaseConfig(env) {
  const url = String(env?.SUPABASE_URL || env?.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const anonKey = String(env?.SUPABASE_ANON_KEY || env?.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) return null;
  return {
    url,
    anonKey,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  };
}

/**
 * 32-bit FNV-1a fingerprint encoded as base36 for immutable cache-busting query params.
 */
export function hashString(str) {
  const input = String(str ?? '');
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Decode a base64 image data URI into `{ mime, bytes }` (Uint8Array), or `null`.
 */
export function parseDataUri(dataUri) {
  if (!dataUri || typeof dataUri !== 'string') return null;
  const match = dataUri.trim().match(DATA_URI_RE);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2].replace(/\s+/g, '');
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { mime, bytes };
  } catch {
    return null;
  }
}

/**
 * Replace inline base64 poster images with cacheable `/api/public/poster-image` URLs
 * while preserving external `https://` URLs and all metadata fields.
 */
export function rewriteInfographicRow(row) {
  if (!row || typeof row !== 'object') return row;
  const id = row.Id ?? row.id;
  const imageUrl = row.ImageUrl ?? row.imageUrl ?? '';
  const rewrittenPrimary =
    typeof imageUrl === 'string' && DATA_URI_RE.test(imageUrl.trim())
      ? `/api/public/poster-image?id=${encodeURIComponent(id)}&idx=0&v=${hashString(imageUrl)}`
      : imageUrl;

  let rewrittenAdditional = row.AdditionalImages ?? row.additionalImages ?? '';
  if (typeof rewrittenAdditional === 'string' && rewrittenAdditional.trim()) {
    try {
      const parsed = JSON.parse(rewrittenAdditional);
      if (Array.isArray(parsed)) {
        const mapped = parsed.map((entry, idx) => {
          if (typeof entry === 'string' && DATA_URI_RE.test(entry.trim())) {
            return `/api/public/poster-image?id=${encodeURIComponent(id)}&idx=${idx + 1}&v=${hashString(entry)}`;
          }
          return entry;
        });
        rewrittenAdditional = JSON.stringify(mapped);
      }
    } catch {
      // Leave malformed AdditionalImages untouched
    }
  } else if (Array.isArray(rewrittenAdditional)) {
    rewrittenAdditional = JSON.stringify(
      rewrittenAdditional.map((entry, idx) => {
        if (typeof entry === 'string' && DATA_URI_RE.test(entry.trim())) {
          return `/api/public/poster-image?id=${encodeURIComponent(id)}&idx=${idx + 1}&v=${hashString(entry)}`;
        }
        return entry;
      })
    );
  }

  return {
    Id: id,
    Title: row.Title ?? row.title ?? '',
    Description: row.Description ?? row.description ?? '',
    ImageUrl: rewrittenPrimary,
    AdditionalImages: rewrittenAdditional,
    Category: row.Category ?? row.category ?? 'General',
    Division: row.Division ?? row.division ?? '',
    PostedAt: row.PostedAt ?? row.postedAt ?? '',
  };
}

export function jsonError(message, status = 500) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function buildCacheControl({ browserSeconds, ttlSeconds, swrSeconds, immutable = false }) {
  const parts = ['public', `max-age=${browserSeconds}`, `s-maxage=${ttlSeconds}`];
  if (swrSeconds > 0) parts.push(`stale-while-revalidate=${swrSeconds}`);
  if (immutable) parts.push('immutable');
  return parts.join(', ');
}

/**
 * Execute `fetcher` behind Cloudflare Cache API (`caches.default`) with
 * isolate-level request coalescing to prevent thundering herds.
 */
export async function withEdgeCache(
  context,
  {
    cacheKeyUrl,
    ttlSeconds = 60,
    browserSeconds = 30,
    swrSeconds = 120,
    immutable = false,
    bypassCache = false,
    fetcher,
  }
) {
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheKey = new Request(cacheKeyUrl, { method: 'GET' });

  if (!bypassCache && cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      hitHeaders.set('X-SESI-Cache', 'HIT');
      return new Response(cached.body, {
        status: cached.status,
        statusText: cached.statusText,
        headers: hitHeaders,
      });
    }
  }

  let promise = !bypassCache ? inFlight.get(cacheKeyUrl) : null;
  if (!promise) {
    promise = Promise.resolve()
      .then(fetcher)
      .finally(() => {
        if (inFlight.get(cacheKeyUrl) === promise) {
          inFlight.delete(cacheKeyUrl);
        }
      });
    if (!bypassCache) {
      inFlight.set(cacheKeyUrl, promise);
    }
  }

  const result = await promise;
  if (!result || result.status !== 200) {
    const errStatus = result?.status || 502;
    return new Response(result?.body || JSON.stringify({ error: 'Upstream fetch failed' }), {
      status: errStatus,
      headers: {
        'Content-Type': result?.contentType || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-SESI-Cache': 'BYPASS',
      },
    });
  }

  const headers = new Headers(result.extraHeaders || {});
  headers.set('Content-Type', result.contentType || 'application/json; charset=utf-8');
  headers.set('Cache-Control', buildCacheControl({ browserSeconds, ttlSeconds, swrSeconds, immutable }));
  headers.set('Vary', 'Accept-Encoding');
  headers.set('X-SESI-Cache', 'MISS');

  const response = new Response(result.body, { status: 200, headers });

  if (!bypassCache && cache && typeof context?.waitUntil === 'function') {
    context.waitUntil(cache.put(cacheKey, response.clone()));
  }

  return response;
}
