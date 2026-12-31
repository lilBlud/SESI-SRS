import { getSupabaseConfig, jsonError, withEdgeCache } from './_edgeCache.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const cfg = getSupabaseConfig(env);
  if (!cfg) {
    return jsonError('Supabase configuration missing on Cloudflare Pages.', 503);
  }

  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('bust');
  const cacheKeyUrl = `${url.origin}/api/public/glossary`;

  return withEdgeCache(context, {
    cacheKeyUrl,
    ttlSeconds: 300,
    browserSeconds: 60,
    swrSeconds: 600,
    bypassCache,
    fetcher: async () => {
      const res = await fetch(`${cfg.url}/rest/v1/GlossaryTerms?select=*&order=Term.asc`, {
        headers: cfg.headers,
      });
      if (!res.ok) {
        return {
          status: res.status,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: `Supabase error ${res.status}` }),
        };
      }
      const rows = await res.json();
      return {
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(Array.isArray(rows) ? rows : []),
      };
    },
  });
}
