import React from 'react';
import { m } from 'motion/react';
import { HomeIcon, BookIcon, QuizIcon, ProfileIcon, SlidingPill } from '../ui';
import { SPRING_PILL } from '../../utils/motionConfig';

export default function DesktopSidebar({
  activeTab,
  setActiveTab,
  user,
  isDark,
  toggleTheme,
  onLogout
}) {
  const tabs = [
    { id: 'home', label: 'Home Dashboard', Icon: HomeIcon },
    { id: 'glossary', label: 'Dictionary', Icon: BookIcon },
    { id: 'quiz', label: 'Knowledge Hub', Icon: QuizIcon },
    { id: 'profile', label: 'My Profile', Icon: ProfileIcon },
  ];

  const preferredName = (user?.preferredName || '').trim();
  const realFullName = (user?.fullName || user?.username || user?.email || 'User').trim();
  const displayName = preferredName || realFullName;
  const division = user?.division || 'Information & Digital';

  return (
    <aside className="hidden lg:flex flex-col justify-between w-72 xl:w-80 shrink-0 h-dvh sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 surface-depth-1 backdrop-blur-xl border-r border-alpha transition-colors select-none">
      {/* ─── Top Brand & Logo ─── */}
      <div className="px-5 py-6">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl overflow-hidden flex items-center justify-center bg-white dark:bg-white/95 border-alpha shadow-xs p-1 shrink-0">
            <img
              src="/assets/logo.png"
              alt="SESB Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-lg lg:text-xl font-black tracking-tight leading-none text-emerald-600 dark:text-emerald-400">
              SESI INSIGHT
            </span>
            <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
              Sabah Electricity Supply Industry
            </span>
          </div>
        </div>

        {/* ─── Navigation Links ─── */}
        <nav className="mt-6 space-y-1.5" aria-label="Desktop navigation">
          {tabs.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm lg:text-[14px] font-bold transition-colors duration-150 active:scale-[0.98] text-left group ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <SlidingPill
                    layoutId="desktop-sidebar-pill"
                    className="rounded-2xl bg-emerald-500 shadow-md shadow-emerald-500/25"
                  />
                )}
                <div className={`relative z-10 shrink-0 transition-transform duration-150 group-hover:scale-105 ${isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500 group-hover:text-emerald-500'}`}>
                  <Icon active={isActive} />
                </div>
                <span className="relative z-10 whitespace-nowrap">{label}</span>
                {isActive && (
                  <m.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={SPRING_PILL}
                    className="relative z-10 ml-auto w-2 h-2 rounded-full bg-white/90 shadow-xs"
                  />
                )}
              </button>
            );
          })}

          {/* Admin Control Panel Tab (Admins Only) */}
          {user?.role === 'Admin' && (
            <div className="pt-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3.5 mb-2">
                Administration
              </div>
              <button
                onClick={() => setActiveTab('admin')}
                aria-current={activeTab === 'admin' ? 'page' : undefined}
                className={`relative w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm lg:text-[14px] font-bold transition-colors duration-150 active:scale-[0.98] text-left group ${
                  activeTab === 'admin'
                    ? 'text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {activeTab === 'admin' && (
                  <SlidingPill
                    layoutId="desktop-sidebar-pill"
                    className="rounded-2xl bg-emerald-600 shadow-md shadow-emerald-600/30"
                  />
                )}
                <div className={`relative z-10 shrink-0 transition-transform duration-150 group-hover:scale-105 ${activeTab === 'admin' ? 'text-white' : 'text-slate-400 dark:text-slate-500 group-hover:text-emerald-500'}`}>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <rect width="7" height="9" x="3" y="3" rx="1.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <rect width="7" height="5" x="14" y="3" rx="1.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <rect width="7" height="9" x="14" y="12" rx="1.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <rect width="7" height="5" x="3" y="16" rx="1.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <span className="relative z-10 whitespace-nowrap font-bold">Admin Control Panel</span>
              </button>
            </div>
          )}
        </nav>
      </div>

      {/* ─── Bottom User Card & Theme Switcher ─── */}
      <div className="p-4 border-t border-alpha space-y-3">
        {/* User Profile Summary */}
        <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 surface-depth-2 border-alpha">
          <div className="w-10 h-10 rounded-[12px] overflow-hidden bg-gradient-brand-oklch text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
            {user?.profilePicture ? (
              <img src={user.profilePicture} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-sm lg:text-[15px] font-extrabold text-slate-800 dark:text-slate-100 truncate leading-tight">
              {displayName}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {division}
            </span>
          </div>
        </div>

        {/* Action Controls (Segmented Theme Switcher + Logout) */}
        <div className="flex items-center justify-between gap-2 pt-1">
          {/* Modern Segmented Theme Switcher (Concentric pill + blurred icon swap) */}
          <div className="inline-flex items-center concentric-pill-group bg-slate-100 dark:bg-slate-800/80 surface-depth-2 border-alpha shadow-xs">
            <button
              onClick={() => isDark && toggleTheme()}
              className={`relative flex items-center gap-1.5 px-2.5 py-1 concentric-pill-item text-xs font-bold transition-colors duration-150 ${
                !isDark
                  ? 'text-amber-600'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              aria-label="Switch to light mode"
              aria-pressed={!isDark}
            >
              {!isDark && (
                <SlidingPill
                  layoutId="theme-pill"
                  className="concentric-pill-item bg-white shadow-xs"
                />
              )}
              <svg className="relative z-10 w-3.5 h-3.5 transition-transform duration-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
              <span className="relative z-10">Light</span>
            </button>
            <button
              onClick={() => !isDark && toggleTheme()}
              className={`relative flex items-center gap-1.5 px-2.5 py-1 concentric-pill-item text-xs font-bold transition-colors duration-150 ${
                isDark
                  ? 'text-amber-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              aria-label="Switch to dark mode"
              aria-pressed={isDark}
            >
              {isDark && (
                <SlidingPill
                  layoutId="theme-pill"
                  className="concentric-pill-item bg-slate-700 shadow-xs"
                />
              )}
              <svg className="relative z-10 w-3.5 h-3.5 transition-transform duration-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
              <span className="relative z-10">Dark</span>
            </button>
          </div>

          {/* Logout Button */}
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 text-xs lg:text-[13px] font-bold text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 transition active:scale-95 px-2.5 py-1.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200/60 dark:hover:border-rose-900/40"
            aria-label="Logout"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <span>Logout</span>
          </button>
        </div>

        {/* Subtle Inquiries & Support Footnote */}
        <div
          className="pt-1 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-default"
          title="For inquiries or support, contact Strategy & Sustainability (SRS) — Sabah Electricity Sdn. Bhd."
        >
          Inquiries &amp; Support: SRS
        </div>
      </div>
    </aside>
  );
}
