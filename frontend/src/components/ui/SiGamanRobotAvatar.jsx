import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { EASE_OUT_EXPO } from '../../utils/motionConfig';

/**
 * Si Gaman — Friendly Sabah Electricity robot companion badge.
 * Used exclusively on the My Profile page.
 */
export function SiGamanRobotAvatar({ size = 'md', showLabel = true }) {
  const dim = size === 'sm' ? 'w-12 h-12' : 'w-16 h-16 sm:w-18 sm:h-18';
  return (
    <div className="flex flex-col items-center shrink-0 select-none" title="Need assistance & support">
      <div className={`${dim} rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-emerald-950/60 dark:to-teal-900/40 border border-emerald-200/80 dark:border-emerald-700/60 flex items-center justify-center shadow-xs p-1`}>
        <svg viewBox="0 0 64 64" className="w-full h-full" role="img" aria-label="Support robot icon">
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
 * Floating bottom-right inquiry & support comic speech-bubble widget (Profile page only).
 * Clicking toggles a curved comic speech bubble pointing directly to the robot icon.
 */
export function SiGamanSupportWidget() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      ref={containerRef}
      className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-40 flex flex-col items-end gap-2"
    >
      <AnimatePresence>
        {open && (
          <m.div
            key="support-speech-bubble"
            role="dialog"
            aria-label="Need assistance and support"
            initial={{ opacity: 0, scale: 0.9, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 4 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="origin-bottom-right drop-shadow-[0_12px_24px_rgba(15,23,42,0.14)] dark:drop-shadow-[0_14px_28px_rgba(0,0,0,0.45)] mb-2.5"
          >
            <div className="w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-600 dark:border-emerald-400 px-4 py-3.5 text-left relative">
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h4 className="text-[13px] font-black text-emerald-700 dark:text-emerald-300 tracking-tight leading-snug pt-0.5">
                  Need Assistance?
                </h4>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close support message"
                  className="w-7 h-7 -mt-1 -mr-1.5 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:focus-visible:outline-emerald-400 shrink-0"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                For any inquiries, feedback, or technical support regarding{' '}
                <span className="font-bold text-slate-900 dark:text-white">SESI INSIGHT</span>, please contact the{' '}
                <span className="font-bold text-emerald-700 dark:text-emerald-400">Strategy &amp; Sustainability (SRS)</span>{' '}
                team — Sabah Electricity Sdn. Bhd.
              </p>

              {/* Seamless curved comic speech tail (masks the 2px bottom border cleanly) */}
              <svg
                width="28"
                height="16"
                viewBox="0 0 28 16"
                className="absolute -bottom-[14px] right-6 pointer-events-none overflow-visible"
                aria-hidden="true"
              >
                <path
                  d="M 1.5 0 L 21.5 0 L 21.5 2.5 C 20.5 7.5 22 11.5 25.5 14.5 C 16 14 8.5 9 2 2.5 L 1.5 0 Z"
                  className="fill-white dark:fill-slate-900"
                />
                <path
                  d="M 2 2 C 8.5 9 16 14 25.5 14.5 C 21.5 11.5 20 7.5 20.5 2"
                  fill="none"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="stroke-emerald-600 dark:stroke-emerald-400"
                />
              </svg>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Need assistance & support"
        title="Need assistance & support"
        className="group transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:focus-visible:outline-emerald-400 rounded-2xl"
      >
        <SiGamanRobotAvatar size="sm" showLabel={false} />
      </button>
    </div>
  );
}
