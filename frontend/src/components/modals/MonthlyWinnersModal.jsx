import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { LeaderboardAvatar } from '../ui';
import { getLeaderboardDirect } from '../../utils/supabaseClient';
import { formatMonthName } from '../../utils/constants';
import { MODAL_BACKDROP, MODAL_DIALOG } from '../../utils/motionConfig';
import {
  shouldShowMonthlyWinnersPopup,
  markMonthlyWinnersSeen,
} from '../../utils/monthlyWinners';

const PODIUM_META = [
  {
    rank: 1,
    medal: '🥇',
    label: '#1',
    ring: 'bg-gradient-to-br from-yellow-300 to-amber-500 text-white shadow-amber-500/40',
    pedestal: 'from-amber-400 via-yellow-400 to-amber-500 text-amber-950 h-28 sm:h-32',
    avatarSize: 'w-16 h-16 sm:w-20 sm:h-20',
    order: 'order-1 sm:order-2',
  },
  {
    rank: 2,
    medal: '🥈',
    label: '#2',
    ring: 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-800 shadow-slate-400/40',
    pedestal: 'from-slate-200 via-slate-300 to-slate-400 text-slate-900 h-20 sm:h-24',
    avatarSize: 'w-14 h-14 sm:w-16 sm:h-16',
    order: 'order-2 sm:order-1',
  },
  {
    rank: 3,
    medal: '🥉',
    label: '#3',
    ring: 'bg-gradient-to-br from-orange-300 to-orange-500 text-white shadow-orange-500/40',
    pedestal: 'from-orange-300 via-amber-400 to-orange-500 text-orange-950 h-16 sm:h-20',
    avatarSize: 'w-14 h-14 sm:w-16 sm:h-16',
    order: 'order-3',
  },
];

export function MonthlyWinnersModal({ user, streak = 0 }) {
  const [decision] = useState(() => {
    if (typeof window === 'undefined') {
      return { show: false, isPreview: false, currentMonthKey: '', previousMonthKey: '' };
    }
    return shouldShowMonthlyWinnersPopup({
      now: new Date(),
      search: window.location.search,
      storage: window.localStorage,
    });
  });

  const [dismissed, setDismissed] = useState(false);
  const [winners, setWinners] = useState([]);
  const [displayMonthKey, setDisplayMonthKey] = useState(decision.previousMonthKey);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!decision.show) return undefined;
    let cancelled = false;

    const loadWinners = async () => {
      const tryKeys = decision.isPreview
        ? [decision.previousMonthKey, decision.currentMonthKey, '2026-10']
        : [decision.previousMonthKey];

      const seenKeys = new Set();
      let found = [];
      let chosenKey = decision.previousMonthKey;

      for (const key of tryKeys) {
        if (!key || seenKeys.has(key)) continue;
        seenKeys.add(key);
        try {
          const rows = await getLeaderboardDirect(key);
          if (Array.isArray(rows) && rows.length > 0) {
            found = rows.slice(0, 3);
            chosenKey = key;
            break;
          }
        } catch {
          // Continue to fallback month in preview mode
        }
      }

      if (!cancelled) {
        setWinners(found);
        setDisplayMonthKey(chosenKey);
        setLoaded(true);
      }
    };

    loadWinners();
    return () => {
      cancelled = true;
    };
  }, [decision]);

  const handleClose = useCallback(() => {
    if (!decision.isPreview && decision.currentMonthKey) {
      markMonthlyWinnersSeen(decision.currentMonthKey);
    }
    setDismissed(true);
  }, [decision]);

  const isVisible = decision.show && !dismissed && loaded && (winners.length > 0 || decision.isPreview);

  useEffect(() => {
    if (!isVisible) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible, handleClose]);

  const monthLabel = formatMonthName(displayMonthKey) || 'Last Month';

  return createPortal(
    <AnimatePresence>
      {isVisible && (
        <m.div
          key="monthly-winners-backdrop"
          {...MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-label="Monthly Leaderboard Winners"
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          onClick={handleClose}
        >
          <m.div
            key="monthly-winners-dialog"
            {...MODAL_DIALOG}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/50 shadow-2xl overflow-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Celebratory Header */}
            <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 px-6 pt-7 pb-6 text-center text-white relative overflow-hidden">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-[11px] font-black uppercase tracking-wider mb-3">
                <span>🎉</span>
                <span>{decision.isPreview ? 'Winners Preview' : 'Monthly Champions'}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                Congratulations!
              </h2>
              <p className="text-xs sm:text-sm text-white/90 font-medium mt-1">
                Top 3 SESI INSIGHT Quiz Leaders • {monthLabel}
              </p>
            </div>

            {/* Podium Body */}
            <div className="px-5 pt-6 pb-6 space-y-6">
              {winners.length === 0 ? (
                <div className="py-8 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
                  No quiz winners recorded yet for {monthLabel}.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-2.5 items-end">
                  {PODIUM_META.map((meta, idx) => {
                    const winner = winners[idx];
                    if (!winner) return null;
                    const displayName = winner.displayName || winner.username;
                    return (
                      <div
                        key={winner.staffId || winner.username || idx}
                        className={`flex flex-col items-center text-center ${meta.order}`}
                      >
                        <div className="text-xl mb-1">{meta.medal}</div>
                        <LeaderboardAvatar
                          entry={winner}
                          user={user}
                          currentStreak={streak}
                          sizeClass={meta.avatarSize}
                          textClass="text-sm font-black"
                          bgClass={meta.ring}
                          shadowClass={meta.ring}
                          isPodium
                        />
                        <div
                          className={`w-full rounded-2xl bg-gradient-to-b ${meta.pedestal} pt-7 pb-3 px-2.5 flex flex-col items-center justify-between shadow-md border border-white/40`}
                        >
                          <div className="min-w-0 w-full">
                            <p className="text-xs sm:text-[13px] font-black truncate leading-tight">
                              {displayName}
                            </p>
                            {winner.division && (
                              <p className="text-[10px] font-semibold opacity-80 truncate mt-0.5">
                                {winner.division}
                              </p>
                            )}
                          </div>
                          <div className="mt-1.5 text-sm font-black tabular-nums">
                            {winner.score} <span className="text-[10px] font-bold opacity-80">pts</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm shadow-lg shadow-emerald-600/25 transition-all active:scale-[0.98]"
              >
                Celebrate &amp; Continue
              </button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
