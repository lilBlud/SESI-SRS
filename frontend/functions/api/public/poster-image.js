import { getSupabaseConfig, jsonError, parseDataUri, withEdgeCache } from './_edgeCache.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const cfg = getSupabaseConfig(env);
  if (!cfg) {
    return jsonError('Supabase configuration missing on Cloudflare Pages.', 503);
  }

  const url = new URL(request.url);
  const idRaw = url.searchParams.get('id') || '';
  const idxRaw = url.searchParams.get('idx') || '0';
  const v = url.searchParams.get('v') || '';

  const id = Number(idRaw);
  const idx = Number(idxRaw);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(idx) || idx < 0) {
    return jsonError('Invalid poster image parameters.', 400);
  }

  const cacheKeyUrl = v
    ? `${url.origin}/api/public/poster-image?id=${id}&idx=${idx}&v=${encodeURIComponent(v)}`
    : `${url.origin}/api/public/poster-image?id=${id}&idx=${idx}`;

  return withEdgeCache(context, {
    cacheKeyUrl,
    ttlSeconds: 86400,
    browserSeconds: 86400,
    swrSeconds: 604800,
    immutable: Boolean(v),
    fetcher: async () => {
      const res = await fetch(
        `${cfg.url}/rest/v1/Infographics?select=Id,ImageUrl,AdditionalImages&Id=eq.${id}&limit=1`,
        { headers: cfg.headers }
      );
      if (!res.ok) {
        return {
          status: res.status,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: `Supabase error ${res.status}` }),
        };
      }
      const rows = await res.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) {
        return {
          status: 404,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: 'Poster not found' }),
        };
      }

      let candidate = '';
      if (idx === 0) {
        candidate = row.ImageUrl || '';
      } else {
        const rawAdd = row.AdditionalImages || '';
        try {
          const arr = Array.isArray(rawAdd) ? rawAdd : JSON.parse(rawAdd);
          if (Array.isArray(arr)) {
            candidate = arr[idx - 1] || '';
          }
        } catch {
          candidate = '';
        }
      }

      if (!candidate || typeof candidate !== 'string') {
        return {
          status: 404,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: 'Image index not found' }),
        };
      }

      if (/^https?:\/\//i.test(candidate.trim())) {
        return {
          status: 302,
          contentType: 'text/plain; charset=utf-8',
          body: '',
          extraHeaders: { Location: candidate.trim() },
        };
      }

      const decoded = parseDataUri(candidate);
      if (!decoded) {
        return {
          status: 404,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: 'Unsupported image format' }),
        };
      }

      return {
        status: 200,
        contentType: decoded.mime,
        body: decoded.bytes,
      };
    },
  });
}
