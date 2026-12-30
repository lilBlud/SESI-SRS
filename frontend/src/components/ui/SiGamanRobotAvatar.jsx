import React from 'react';

/**
 * Si Gaman — Friendly Sabah Electricity robot companion badge.
 * Used exclusively on the My Profile card.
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
