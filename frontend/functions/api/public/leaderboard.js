import { getSupabaseConfig, jsonError, withEdgeCache } from './_edgeCache.js';

const MONTH_RE = /^\d{4}-\d{2}$/;
const MOCK_LEADERBOARD_NAMES = new Set([
  'demo',
  'demo user',
  'demo-001',
  'ka',
  'evelien',
  'quizwiz',
  'coolcat',
  'cameron',
  'petrus',
]);

function buildStaffIndex(staffList) {
  const byId = {};
  const byAlias = {};
  for (const s of staffList || []) {
    if (!s) continue;
    if (s.Id != null) byId[s.Id] = s;
    const aliases = [s.FullName, s.PreferredName, s.Email, s.StaffId].filter(Boolean);
    for (const a of aliases) {
      byAlias[String(a).trim().toLowerCase()] = s;
    }
  }
  return {
    find(identifier, id) {
      if (id != null && byId[id]) return byId[id];
      if (!identifier) return null;
      return byAlias[String(identifier).trim().toLowerCase()] || null;
    },
  };
}

function isExcludedAccount(u, p, staff, staffId) {
  const s1 = String(u || '').toLowerCase().trim();
  const s2 = String(p || '').toLowerCase().trim();
  const sf = String(staff?.FullName || '').toLowerCase().trim();
  const sp = String(staff?.PreferredName || '').toLowerCase().trim();
  const se = String(staff?.Email || '').toLowerCase().trim();
  const sd = String(staff?.Division || '').toUpperCase().trim();
  const sid = staff?.Id ?? staffId;

  if (
    MOCK_LEADERBOARD_NAMES.has(s1) ||
    MOCK_LEADERBOARD_NAMES.has(s2) ||
    MOCK_LEADERBOARD_NAMES.has(sf) ||
    MOCK_LEADERBOARD_NAMES.has(sp)
  ) {
    return true;
  }
  if (s1.includes('demo') || s2.includes('demo') || sf.includes('demo') || se.includes('demo')) {
    return true;
  }
  if (sf.includes('[deleted user]') || sd === 'DELETED' || se.startsWith('deleted_') || sid === 8 || sid === 9) {
    return true;
  }
  if (se === 'admin@test.com' && !sd) {
    return true;
  }
  return false;
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const cfg = getSupabaseConfig(env);
  if (!cfg) {
    return jsonError('Supabase configuration missing on Cloudflare Pages.', 503);
  }

  const url = new URL(request.url);
  const month = (url.searchParams.get('month') || '').trim();
  if (!MONTH_RE.test(month)) {
    return jsonError('Invalid month format. Expected YYYY-MM.', 400);
  }

  const bypassCache = url.searchParams.has('bust');
  const cacheKeyUrl = `${url.origin}/api/public/leaderboard?month=${month}`;

  return withEdgeCache(context, {
    cacheKeyUrl,
    ttlSeconds: 30,
    browserSeconds: 15,
    swrSeconds: 60,
    bypassCache,
    fetcher: async () => {
      const [ansRes, staffRes] = await Promise.all([
        fetch(
          `${cfg.url}/rest/v1/UserAnswers?select=Username,PreferredName,Division,PointsAwarded,DateAnswered,staff_id&Month=eq.${encodeURIComponent(month)}`,
          { headers: cfg.headers }
        ),
        fetch(
          `${cfg.url}/rest/v1/StaffUsers?select=Id,FullName,PreferredName,Email,StaffId,Division`,
          { headers: cfg.headers }
        ),
      ]);

      if (!ansRes.ok) {
        return {
          status: ansRes.status,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: `Supabase error ${ansRes.status}` }),
        };
      }

      const raw = await ansRes.json();
      if (!Array.isArray(raw) || raw.length === 0) {
        return {
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: '[]',
        };
      }

      const staffRows = staffRes.ok ? await staffRes.json() : [];
      const staffIndex = buildStaffIndex(Array.isArray(staffRows) ? staffRows : []);
      const groups = {};

      for (const a of raw) {
        const u = String(a.Username ?? '').trim();
        const p = String(a.PreferredName ?? '').trim();
        const sid = a.staff_id;
        const staff = staffIndex.find(u, sid) || staffIndex.find(p);
        if (isExcludedAccount(u, p, staff, sid)) continue;

        const key = staff ? `staff_${staff.Id}` : (u || p || 'Anonymous');
        const currentDisplayName =
          String(staff?.PreferredName || '').trim() ||
          p ||
          String(staff?.FullName || '').trim() ||
          u ||
          'Anonymous';
        const realFullName = String(staff?.FullName || '').trim() || u || currentDisplayName;

        if (!groups[key]) {
          groups[key] = {
            key,
            username: realFullName,
            displayName: currentDisplayName,
            score: 0,
            division: String(staff?.Division || '').trim() || String(a.Division || 'General'),
            dateTaken: a.DateAnswered || '',
            streak: 0,
            profilePicture: null,
            staffId: staff?.Id ?? sid ?? null,
          };
        }
        groups[key].score += Number(a.PointsAwarded ?? 0);
      }

      const top10 = Object.values(groups)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      const topStaffIds = [
        ...new Set(top10.map(e => Number(e.staffId)).filter(id => Number.isInteger(id) && id > 0)),
      ];

      if (topStaffIds.length > 0) {
        const picRes = await fetch(
          `${cfg.url}/rest/v1/StaffUsers?select=Id,ProfilePicture&Id=in.(${topStaffIds.join(',')})`,
          { headers: cfg.headers }
        );
        if (picRes.ok) {
          const pics = await picRes.json();
          if (Array.isArray(pics) && pics.length > 0) {
            const picMap = new Map(pics.map(p => [Number(p.Id), p.ProfilePicture || null]));
            for (const entry of top10) {
              const numId = Number(entry.staffId);
              if (Number.isInteger(numId) && picMap.has(numId)) {
                entry.profilePicture = picMap.get(numId);
              }
            }
          }
        }
      }

      return {
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(top10),
      };
    },
  });
}
