import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { LeaderboardAvatar } from '../ui';
import { extractUserTargets, getLeaderboardDirect } from '../../utils/supabaseClient';
import { currentMonth, currentMonthLabel, formatMonthName } from '../../utils/constants';
import { MODAL_BACKDROP, MODAL_SHEET } from '../../utils/motionConfig';

const DEFAULT_MEDALS = ['🥇', '🥈', '🥉'];
const SEEDED_MONTHS = ['2027-01', '2026-12', '2026-11', '2026-10'];

function buildMonthOptions() {
  const keys = new Set([currentMonth, ...SEEDED_MONTHS]);
  return Array.from(keys)
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a))
    .map(key => ({ key, label: formatMonthName(key) || key }));
}

export function FullLeaderboardModal({
  isOpen,
  onClose,
  leaderboard = [],
  user,
  streak = 0,
  isDark = false,
  onTakeQuiz
}) {
  const userTargets = extractUserTargets(user);
  const currentDisplayName = user?.preferredName || user?.fullName || user?.username || user?.email || "User";
  const realFullName = user?.fullName || user?.username || user?.email || "User";

  const monthOptions = useMemo(() => buildMonthOptions(), []);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [monthData, setMonthData] = useState(null); // { key, rows }
  const [loadingMonth, setLoadingMonth] = useState(false);

  const isDefaultMonth = selectedMonth === currentMonth;
  const activeLeaderboard = isDefaultMonth
    ? leaderboard
    : (monthData?.key === selectedMonth ? monthData.rows : []);
  const activeMonthLabel = isDefaultMonth
    ? currentMonthLabel
    : (formatMonthName(selectedMonth) || selectedMonth);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleMonthChange = (nextMonth) => {
    setSelectedMonth(nextMonth);
    if (nextMonth === currentMonth) {
      setLoadingMonth(false);
      return;
    }
    setLoadingMonth(true);
    getLeaderboardDirect(nextMonth)
      .then(rows => {
        setMonthData({ key: nextMonth, rows: Array.isArray(rows) ? rows : [] });
      })
      .catch(() => {
        setMonthData({ key: nextMonth, rows: [] });
      })
      .finally(() => {
        setLoadingMonth(false);
      });
  };

  const handleTakeQuiz = () => {
    if (onClose) onClose();
    if (onTakeQuiz) onTakeQuiz();
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="full-leaderboard-backdrop"
          {...MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-label="Full Leaderboard"
          className="fixed inset-0 z-[100] flex justify-center bg-slate-950/70 backdrop-blur-sm"
          onClick={onClose}
        >
          <m.div
            key="full-leaderboard-sheet"
            {...MODAL_SHEET}
            className="app-shell-frame h-[100dvh] flex flex-col bg-slate-100 dark:bg-slate-900 shadow-2xl relative overflow-hidden border-x border-slate-200/50 dark:border-slate-800 text-slate-900 dark:text-slate-100"
            onClick={e => e.stopPropagation()}
          >
        {/* Background Pattern with smooth cross-fade */}
        <img
          src="/assets/hd_light_topo.jpg"
          alt="Background Light"
          className={`absolute inset-0 w-full h-full object-cover object-center -z-20 pointer-events-none transition-opacity duration-350 ease-in-out ${
            isDark ? 'opacity-0' : 'opacity-40'
          }`}
        />
        <img
          src="/assets/hd_dark_topo.jpg"
          alt="Background Dark"
          className={`absolute inset-0 w-full h-full object-cover object-center -z-20 pointer-events-none transition-opacity duration-350 ease-in-out ${
            isDark ? 'opacity-20' : 'opacity-0'
          }`}
        />
        <div
          className={`absolute inset-0 bg-slate-950/40 -z-10 pointer-events-none transition-opacity duration-350 ease-in-out ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Mobile Header */}
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-4 pb-4 pt-[max(env(safe-area-inset-top),24px)] flex items-center shadow-md z-10 relative shrink-0">
          <button 
            onClick={onClose} 
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white active:scale-95 transition-[transform,background-color] shrink-0" 
            aria-label="Go back"
          >
            <span className="text-xl leading-none font-bold">←</span>
          </button>
          <div className="flex-1 text-center pr-8">
            <h2 className="text-[17px] font-black text-white leading-tight">Full Leaderboard</h2>
            <p className="text-[11px] text-white/80 font-medium">{activeMonthLabel}</p>
          </div>
        </div>

        {/* Scrollable Leaderboard List */}
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] space-y-3 custom-scrollbar">
          {/* Month Switcher */}
          <div className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-md rounded-2xl p-2.5 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 pl-1 shrink-0">
              Month
            </span>
            <select
              value={selectedMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              aria-label="Select leaderboard month"
              className="flex-1 max-w-[220px] h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            >
              {monthOptions.map(opt => (
                <option key={opt.key} value={opt.key}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Leaderboard Profile Banner */}
          <div className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-md rounded-2xl p-3 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0 pr-2">
              <LeaderboardAvatar
                entry={{ 
                  staffId: user?.staffId || user?.id,
                  username: realFullName, 
                  displayName: currentDisplayName, 
                  profilePicture: user?.profilePicture 
                }}
                user={user}
                currentStreak={streak}
                sizeClass="w-9 h-9"
                textClass="text-[12px] font-black text-white"
                bgClass="bg-gradient-to-br from-emerald-400 to-teal-500"
              />
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Your Leaderboard Profile</div>
                <div className="text-[13px] font-black text-slate-800 dark:text-white truncate">
                  {currentDisplayName}
                </div>
                {user?.preferredName && user?.preferredName !== realFullName && (
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {realFullName}
                  </div>
                )}
              </div>
            </div>
          </div>

          {loadingMonth ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-7 h-7 border-3 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Loading {activeMonthLabel} rankings...
              </p>
            </div>
          ) : activeLeaderboard.length === 0 ? (
            <div className="bg-white/95 dark:bg-slate-800/90 rounded-3xl p-8 border border-dashed border-amber-300 dark:border-amber-700/60 text-center space-y-3 shadow-sm">
              <div className="text-4xl">🏆</div>
              <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white uppercase">
                BE THE FIRST ONE TO ANSWER
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                No scores recorded yet for {activeMonthLabel}. Complete the monthly quiz to claim the #1 spot!
              </p>
              {onTakeQuiz && (
                <button
                  type="button"
                  onClick={handleTakeQuiz}
                  className="mt-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition-all active:scale-95"
                >
                  Take Monthly Quiz
                </button>
              )}
            </div>
          ) : activeLeaderboard.map((entry, idx) => {
            const isMe = user && userTargets.length > 0 && (
              (entry.staffId && user?.id && String(entry.staffId) === String(user.id)) ||
              (entry.username && userTargets.includes(entry.username.trim().toLowerCase())) ||
              (entry.displayName && userTargets.includes(entry.displayName.trim().toLowerCase())) ||
              (entry.aliases && entry.aliases.some(a => userTargets.includes(a)))
            );
            const displayName = entry.displayName || entry.username;
            return (
              <div key={entry.staffId || entry.username || idx} className={`px-4 py-3 rounded-2xl flex items-center gap-3 transition-colors shadow-sm ${
                idx === 0 ? 'bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/30 border border-amber-200/50 dark:border-amber-800/50' :
                idx === 1 ? 'bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50' :
                idx === 2 ? 'bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800/30' :
                isMe ? 'bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-800' :
                'bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700'
              }`}>
                <div className="text-2xl font-black w-8 text-center shrink-0">
                  {idx < 3 ? DEFAULT_MEDALS[idx] : <span className="text-sm font-bold text-slate-400">#{idx + 1}</span>}
                </div>
                <LeaderboardAvatar
                  entry={entry}
                  user={user}
                  currentStreak={streak}
                  sizeClass="w-9 h-9"
                  textClass="text-[11px] font-black text-slate-700 dark:text-slate-200"
                  bgClass={
                    idx === 0 ? "bg-gradient-to-br from-yellow-300 to-amber-500 text-white" :
                    idx === 1 ? "bg-gradient-to-br from-slate-200 to-slate-400 text-slate-800" :
                    idx === 2 ? "bg-gradient-to-br from-orange-300 to-orange-500 text-white" :
                    "bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-700 dark:to-slate-600"
                  }
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="font-bold text-[14px] truncate text-slate-900 dark:text-white">{displayName}</p>
                    {isMe && <span className="text-[9px] bg-emerald-500 text-white px-1.5 py-0.5 rounded-full font-bold">You</span>}
                  </div>
                  {displayName !== entry.username && (
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {entry.username}
                    </div>
                  )}
                  <div className="text-[10px] font-medium text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-1.5 truncate">
                    <span>{entry.division}</span>
                  </div>
                </div>
                <div className="font-black text-emerald-600 dark:text-emerald-400 text-[15px] whitespace-nowrap shrink-0 tabular-nums">
                  {entry.score} <span className="text-[10px] text-slate-400 font-semibold">pts</span>
                </div>
              </div>
            );
          })}
        </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
