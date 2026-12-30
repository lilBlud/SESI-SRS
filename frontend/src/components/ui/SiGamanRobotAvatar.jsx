import React, { useState, useEffect } from 'react';

/**
 * Si Gaman — Friendly Sabah Electricity robot companion badge.
 * Used exclusively on the My Profile page.
 */
export function SiGamanRobotAvatar({ size = 'md', showLabel = true }) {
  const dim = size === 'sm' ? 'w-12 h-12' : 'w-16 h-16 sm:w-18 sm:h-18';
  return (
    <div className="flex flex-col items-center shrink-0 select-none" title="Si Gaman — Your SESI INSIGHT companion">
      <div className={`${dim} rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-emerald-950/60 dark:to-teal-900/40 border border-emerald-200/80 dark:border-emerald-700/60 flex items-center justify-center shadow-xs p-1`}>
        <svg viewBox="0 0 64 64" className="w-full h-full" role="img" aria-label="Si Gaman robot avatar">
          {/* Lightning Antenna */}
          <line x1="32" y1="14" x2="32" y2="20" stroke="#059669" strokeWidth="3" strokeLinecap="round" />
          <path d="M33.5 3 L27 11 H32 L30.5 16 L37 8 H32 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="0.8" strokeLinejoin="round" />
          {/* Side Ears */}
          <rect x="7" y="29" width="6" height="12" rx="3" fill="#0F766E" />
          <rect x="51" y="29" width="6" height="12" rx="3" fill="#0F766E" />
          {/* Robot Head */}
          <rect x="12" y="20" width="40" height="30" rx="11" fill="#059669" />
          <rect x="14" y="22" width="36" height="26" rx="9.5" fill="#10B981" />
          {/* Helmet Highlight */}
          <path d="M19 25 Q32 22 45 25" stroke="#A7F3D0" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.7" />
          {/* Dark Visor */}
          <rect x="17" y="27" width="30" height="16" rx="6" fill="#0F172A" />
          {/* Glowing Eyes */}
          <circle cx="25.5" cy="34.5" r="3.4" fill="#34D399" />
          <circle cx="38.5" cy="34.5" r="3.4" fill="#34D399" />
          <circle cx="24.5" cy="33.3" r="1.1" fill="#ECFDF5" />
          <circle cx="37.5" cy="33.3" r="1.1" fill="#ECFDF5" />
          {/* Friendly Smile */}
          <path d="M27.5 39.2 Q32 42 36.5 39.2" stroke="#34D399" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          {/* Collar / Shoulders */}
          <rect x="20" y="51" width="24" height="8" rx="4" fill="#0F766E" />
          <circle cx="32" cy="55" r="2" fill="#FDE68A" />
        </svg>
      </div>
      {showLabel && (
        <span className="mt-1 text-[10px] font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/70 dark:border-emerald-800/60">
          Si Gaman
        </span>
      )}
    </div>
  );
}

/**
 * Floating bottom-right Si Gaman inquiry & support widget (Profile page only).
 * Clicking toggles a speech-bubble card with SRS contact details.
 */
export function SiGamanSupportWidget() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-40 flex flex-col items-end gap-2">
      {open && (
        <div
          role="dialog"
          aria-label="Need assistance and support"
          className="w-72 max-w-[calc(100vw-2rem)] rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-500/80 dark:border-emerald-400/70 shadow-[0_10px_28px_rgba(15,23,42,0.16)] p-4 text-left animate-slideUp relative mb-1.5"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <h4 className="text-xs font-black text-emerald-700 dark:text-emerald-300 tracking-tight">
                Need Assistance?
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close support message"
              className="w-6 h-6 -mt-1 -mr-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center text-xs font-bold transition active:scale-90 shrink-0"
            >
              ✕
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            For any inquiries, feedback, or technical support regarding{' '}
            <span className="font-bold text-slate-900 dark:text-white">SESI INSIGHT</span>, please contact the{' '}
            <span className="font-bold text-emerald-700 dark:text-emerald-400">Strategy &amp; Sustainability (SRS)</span>{' '}
            team — Sabah Electricity Sdn. Bhd.
          </p>
          {/* Comic speech-bubble pointer tail */}
          <span
            aria-hidden="true"
            className="w-4 h-4 rotate-45 rounded-br-[2px] border-r-2 border-b-2 border-emerald-500/80 dark:border-emerald-400/70 bg-white dark:bg-slate-900 absolute -bottom-[9px] right-4"
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Need assistance & support"
        title="Need assistance & support"
        className="group transition-transform duration-150 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-2xl"
      >
        <SiGamanRobotAvatar size="sm" showLabel={false} />
      </button>
    </div>
  );
}
