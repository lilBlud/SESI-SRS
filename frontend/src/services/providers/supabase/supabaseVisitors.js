import { supabase } from '../../../services/apiConfig';
import { isDeletedStaffRow } from '../../../utils/rbac';
import { EXCLUDED_VISITOR_NAMES, isMissingRpcError } from './supabaseHelpers';

async function getVisitorStats(includeRecent = true) {
  if (typeof supabase.rpc === 'function') {
    const { data: rpcRes, error: rpcErr } = await supabase.rpc('sesi_get_visitor_stats', {
      p_include_recent: Boolean(includeRecent),
    });
    if (!rpcErr && rpcRes) {
      return rpcRes;
    }
    if (rpcErr && !isMissingRpcError(rpcErr)) {
      throw rpcErr;
    }
  }

  const [logsRes, staffRes] = await Promise.all([
    supabase
      .from('VisitorLogs')
      .select('Id, VisitorId, Username, Division, VisitedAt')
      .order('VisitedAt', { ascending: false })
      .limit(5000),
    supabase.from('StaffUsers').select('Id, FullName, Email, Division'),
  ]);

  const validLogs = (logsRes.data || []).filter(v => {
    const uname = (v.Username || '').trim().toLowerCase();
    const vid = (v.VisitorId || '').trim();
    return !EXCLUDED_VISITOR_NAMES.has(uname) && !vid.startsWith('v_seed_');
  });

  const mytOffsetMs = 8 * 60 * 60 * 1000;
  const todayStartMs = Math.floor((Date.now() + mytOffsetMs) / 86400000) * 86400000 - mytOffsetMs;

  const totalVisits = validLogs.length;
  const todayVisitorsSet = new Set();
  const divCounts = {};

  for (const v of validLogs) {
    const uname = (v.Username || '').trim();
    const visitedMs = v.VisitedAt ? new Date(v.VisitedAt).getTime() : 0;
    if (visitedMs >= todayStartMs && uname) {
      todayVisitorsSet.add(uname.toLowerCase());
    }
    const div = (v.Division || '').trim();
    if (div && div !== 'General' && div.toUpperCase() !== 'IDD') {
      divCounts[div] = (divCounts[div] || 0) + 1;
    }
  }

  const staffCount = (staffRes.data || []).filter(u => !isDeletedStaffRow(u)).length;
  const distinctLoggedStaff = new Set(validLogs.map(l => (l.Username || '').trim().toLowerCase()).filter(Boolean)).size;
  const uniqueVisitors = staffCount || distinctLoggedStaff;

  const divisionBreakdown = Object.entries(divCounts)
    .map(([division, count]) => ({ division, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    totalVisits,
    todayVisits: todayVisitorsSet.size,
    uniqueVisitors,
    divisionBreakdown,
    recentVisits: validLogs.slice(0, 25).map(v => ({
      id: v.Id ?? v.id,
      visitorId: v.VisitorId ?? '',
      username: v.Username,
      division: v.Division || 'General',
      visitedAt: v.VisitedAt || new Date().toISOString(),
    })),
  };
}

async function recordVisitor(payload, { includeStats = true } = {}) {
  const cleanUsername = (payload?.username || '').trim();
  const lowerName = cleanUsername.toLowerCase();
  if (
    cleanUsername &&
    lowerName !== 'anonymous visitor' &&
    lowerName !== 'demo user'
  ) {
    const fifteenMinAgoIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: recent } = await supabase
      .from('VisitorLogs')
      .select('Id')
      .eq('Username', cleanUsername)
      .gte('VisitedAt', fifteenMinAgoIso)
      .limit(1);

    if (!recent || recent.length === 0) {
      await supabase.from('VisitorLogs').insert([
        {
          VisitorId: payload.visitorId,
          Username: cleanUsername,
          Division: payload.division || '',
          Path: payload.path || '/',
          VisitedAt: new Date().toISOString(),
        },
      ]);
    }
  }
  return includeStats ? await getVisitorStats() : null;
}

export const supabaseVisitors = {
  getVisitorStats,
  recordVisitor,
};
