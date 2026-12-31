import { useState, useEffect, useCallback, useRef } from 'react';
import { recordVisitorDirect, getVisitorStatsDirect } from '../utils/supabaseClient';
import { isDemoUser } from '../utils/rbac';

const STATS_STORAGE_KEY = 'sesi_cached_visitor_stats';
const VISIT_COOLDOWN_PREFIX = 'sesi_visit_recorded_at_';
export const VISIT_COOLDOWN_MS = 30 * 60 * 1000;

const DEFAULT_STATS = { totalVisits: 0, todayVisits: 0, uniqueVisitors: 0 };

export function shouldRecordVisitNow(
  visitorId,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  nowMs = Date.now(),
  cooldownMs = VISIT_COOLDOWN_MS
) {
  if (!visitorId) return false;
  try {
    const raw = storage?.getItem?.(`${VISIT_COOLDOWN_PREFIX}${visitorId}`);
    if (!raw) return true;
    const lastMs = Number(raw);
    if (!Number.isFinite(lastMs) || lastMs <= 0) return true;
    return nowMs - lastMs >= cooldownMs;
  } catch {
    return true;
  }
}

export function markVisitRecorded(
  visitorId,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  nowMs = Date.now()
) {
  if (!visitorId) return;
  try {
    storage?.setItem?.(`${VISIT_COOLDOWN_PREFIX}${visitorId}`, String(nowMs));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

/**
 * Custom hook to manage platform visitor tracking and analytics state.
 * - Throttles VisitorLogs writes per staff via a 30-minute client cooldown.
 * - Only Admins fetch full VisitorLogs aggregate stats (eliminates 2,000x heavy reads).
 */
export function useVisitorTracking(user) {
  const [visitorStats, setVisitorStats] = useState(() => {
    try {
      const saved = localStorage.getItem(STATS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_STATS;
    } catch {
      return DEFAULT_STATS;
    }
  });

  const lastRecordedKeyRef = useRef('');

  const saveStats = useCallback((stats) => {
    if (!stats) return;
    setVisitorStats(stats);
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify({
        totalVisits: stats.totalVisits ?? 0,
        todayVisits: stats.todayVisits ?? 0,
        uniqueVisitors: stats.uniqueVisitors ?? 0
      }));
    } catch {}
  }, []);

  useEffect(() => {
    const cleanUsername = (user?.fullName || user?.preferredName || user?.email || '').trim();
    if (!user) return;
    const isDemoOrAnon = !cleanUsername || isDemoUser(user);
    const isAdmin = user?.role === 'Admin';

    // Demo/anonymous users never view analytics and never write VisitorLogs
    if (isDemoOrAnon) {
      return;
    }

    const visitorId = `staff_${user?.id || user?.staffId || user?.email || cleanUsername.toLowerCase().replace(/\s+/g, '_')}`;
    const cleanDivision = user?.division || 'Information & Digital';
    const currentKey = `${visitorId}:${cleanUsername}:${cleanDivision}:${isAdmin ? 'admin' : 'staff'}`;

    if (lastRecordedKeyRef.current === currentKey) {
      return;
    }
    lastRecordedKeyRef.current = currentKey;

    const shouldWrite = shouldRecordVisitNow(visitorId);

    if (shouldWrite) {
      const payload = {
        visitorId,
        username: cleanUsername,
        division: cleanDivision,
        path: typeof window !== 'undefined' ? window.location.pathname : '/',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        staffId: user?.id || null
      };

      recordVisitorDirect(payload, { includeStats: isAdmin })
        .then(stats => {
          markVisitRecorded(visitorId);
          if (isAdmin && stats) saveStats(stats);
        })
        .catch(err => {
          console.warn('Visitor tracking record error:', err);
        });
    } else if (isAdmin) {
      getVisitorStatsDirect()
        .then(stats => {
          if (stats) saveStats(stats);
        })
        .catch(err => {
          console.warn('Visitor stats refresh error:', err);
        });
    }
  }, [user, saveStats]);

  const refreshVisitorStats = useCallback(async () => {
    try {
      const stats = await getVisitorStatsDirect();
      if (stats) saveStats(stats);
      return stats;
    } catch (err) {
      console.warn('Visitor stats refresh error:', err);
      return null;
    }
  }, [saveStats]);

  return { visitorStats, refreshVisitorStats };
}
