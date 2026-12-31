import { getSupabaseConfig, jsonError, withEdgeCache } from './_edgeCache.js';

const MONTH_RE = /^\d{4}-\d{2}$/;

export async function onRequestGet(context) {
  const { request, env } = context;
  const cfg = getSupabaseConfig(env);
  if (!cfg) {
    return jsonError('Supabase configuration missing on Cloudflare Pages.', 503);
  }

  const url = new URL(request.url);
  const type = (url.searchParams.get('type') || 'summary').trim().toLowerCase();
  const bypassCache = url.searchParams.has('bust');

  if (type === 'summary') {
    const cacheKeyUrl = `${url.origin}/api/public/quiz?type=summary`;
    return withEdgeCache(context, {
      cacheKeyUrl,
      ttlSeconds: 120,
      browserSeconds: 60,
      swrSeconds: 300,
      bypassCache,
      fetcher: async () => {
        const res = await fetch(`${cfg.url}/rest/v1/QuizQuestions?select=Id,Month`, {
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
        const summary = Array.isArray(rows)
          ? rows.map(q => ({ id: q.Id ?? q.id, month: q.Month ?? q.month }))
          : [];
        return {
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify(summary),
        };
      },
    });
  }

  if (type === 'questions') {
    const month = (url.searchParams.get('month') || '').trim();
    if (!MONTH_RE.test(month)) {
      return jsonError('Invalid month format. Expected YYYY-MM.', 400);
    }

    const cacheKeyUrl = `${url.origin}/api/public/quiz?type=questions&month=${month}`;
    return withEdgeCache(context, {
      cacheKeyUrl,
      ttlSeconds: 120,
      browserSeconds: 60,
      swrSeconds: 300,
      bypassCache,
      fetcher: async () => {
        // Explicitly omit CorrectOption so answers are never leaked to the browser
        const res = await fetch(
          `${cfg.url}/rest/v1/QuizQuestions?select=Id,Month,QuestionText,OptionA,OptionB,OptionC,OptionD&Month=eq.${encodeURIComponent(month)}`,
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
        return {
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify(Array.isArray(rows) ? rows : []),
        };
      },
    });
  }

  return jsonError('Invalid quiz query type. Use summary or questions.', 400);
}
