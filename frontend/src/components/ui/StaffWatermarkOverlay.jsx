import React, { useId } from 'react';

/**
 * Non-interactive tiled diagonal watermark overlay displaying the viewer's Staff ID.
 * Uses an inline SVG <pattern> so it stays CSP-safe and adapts to light/dark themes.
 */
export function StaffWatermarkOverlay({ text = '', className = '' }) {
  const rawId = useId();
  const label = String(text || '').trim();
  if (!label) return null;

  const patternId = `sesi-wm-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const approxWidth = Math.max(220, label.length * 8 + 70);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden z-10 opacity-[0.08] dark:opacity-[0.11] text-slate-900 dark:text-white ${className}`}
    >
      <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id={patternId}
            width={approxWidth}
            height={140}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-26)"
          >
            <text
              x={approxWidth / 2}
              y={70}
              fill="currentColor"
              fontSize="13"
              fontWeight="700"
              fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
              textAnchor="middle"
              dominantBaseline="middle"
              letterSpacing="0.06em"
            >
              {label}
            </text>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
