/**
 * Offline-safe geometric robot/tech SVG avatar presets (CSP-friendly data URIs).
 * Used as default avatars across Leaderboard, Podium, Profile, and Photo Picker.
 */

function buildRobotSvg({ bg1, bg2, shell, visor, eye, accent, antenna = 'circle' }) {
  const antennaTop =
    antenna === 'bolt'
      ? `<polygon points="50,12 45,22 50,22 48,30 56,20 51,20" fill="${accent}"/>`
      : antenna === 'diamond'
      ? `<polygon points="50,11 56,18 50,25 44,18" fill="${accent}"/>`
      : `<circle cx="50" cy="16" r="5" fill="${accent}"/>`;

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img">`,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`,
    `<stop offset="0%" stop-color="${bg1}"/>`,
    `<stop offset="100%" stop-color="${bg2}"/>`,
    `</linearGradient></defs>`,
    `<rect width="100" height="100" rx="50" fill="url(#g)"/>`,
    `<rect x="48" y="20" width="4" height="12" rx="2" fill="${shell}"/>`,
    antennaTop,
    `<rect x="19" y="45" width="7" height="18" rx="3.5" fill="${accent}"/>`,
    `<rect x="74" y="45" width="7" height="18" rx="3.5" fill="${accent}"/>`,
    `<rect x="24" y="30" width="52" height="44" rx="14" fill="${shell}"/>`,
    `<rect x="31" y="40" width="38" height="22" rx="8" fill="${visor}"/>`,
    `<circle cx="42" cy="51" r="4.5" fill="${eye}"/>`,
    `<circle cx="58" cy="51" r="4.5" fill="${eye}"/>`,
    `<circle cx="43.5" cy="49.5" r="1.4" fill="#ffffff"/>`,
    `<circle cx="59.5" cy="49.5" r="1.4" fill="#ffffff"/>`,
    `<rect x="43" y="66" width="14" height="3.5" rx="1.75" fill="${accent}" opacity="0.9"/>`,
    `<path d="M30 88 C30 78, 70 78, 70 88 L70 100 L30 100 Z" fill="${shell}" opacity="0.92"/>`,
    `<rect x="44" y="82" width="12" height="8" rx="3" fill="${accent}"/>`,
    `</svg>`,
  ].join('');

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const AVATAR_PRESETS = [
  {
    id: 'emerald-grid',
    label: 'Grid Bot',
    dataUri: buildRobotSvg({
      bg1: '#065f46',
      bg2: '#14b8a6',
      shell: '#f8fafc',
      visor: '#0f172a',
      eye: '#34d399',
      accent: '#10b981',
      antenna: 'circle',
    }),
  },
  {
    id: 'sapphire-circuit',
    label: 'Circuit',
    dataUri: buildRobotSvg({
      bg1: '#1e3a8a',
      bg2: '#38bdf8',
      shell: '#eff6ff',
      visor: '#0f172a',
      eye: '#38bdf8',
      accent: '#0ea5e9',
      antenna: 'diamond',
    }),
  },
  {
    id: 'amber-solar',
    label: 'Solar',
    dataUri: buildRobotSvg({
      bg1: '#b45309',
      bg2: '#fbbf24',
      shell: '#fffbeb',
      visor: '#1e293b',
      eye: '#fbbf24',
      accent: '#f59e0b',
      antenna: 'bolt',
    }),
  },
  {
    id: 'violet-cyber',
    label: 'Volt',
    dataUri: buildRobotSvg({
      bg1: '#4c1d95',
      bg2: '#a855f7',
      shell: '#f5f3ff',
      visor: '#0f172a',
      eye: '#c084fc',
      accent: '#8b5cf6',
      antenna: 'diamond',
    }),
  },
  {
    id: 'teal-hydro',
    label: 'Hydro',
    dataUri: buildRobotSvg({
      bg1: '#115e59',
      bg2: '#22d3ee',
      shell: '#ecfeff',
      visor: '#0f172a',
      eye: '#2dd4bf',
      accent: '#06b6d4',
      antenna: 'circle',
    }),
  },
  {
    id: 'rose-spark',
    label: 'Spark',
    dataUri: buildRobotSvg({
      bg1: '#9f1239',
      bg2: '#fb7185',
      shell: '#fff1f2',
      visor: '#1e293b',
      eye: '#fda4af',
      accent: '#f43f5e',
      antenna: 'bolt',
    }),
  },
  {
    id: 'indigo-pulse',
    label: 'Pulse',
    dataUri: buildRobotSvg({
      bg1: '#312e81',
      bg2: '#6366f1',
      shell: '#eef2ff',
      visor: '#0f172a',
      eye: '#818cf8',
      accent: '#4f46e5',
      antenna: 'circle',
    }),
  },
  {
    id: 'slate-core',
    label: 'Core',
    dataUri: buildRobotSvg({
      bg1: '#1e293b',
      bg2: '#475569',
      shell: '#e2e8f0',
      visor: '#0f172a',
      eye: '#34d399',
      accent: '#64748b',
      antenna: 'diamond',
    }),
  },
];

/**
 * Pick a consistent preset avatar SVG data URI for any staff ID / username seed.
 */
export function getDeterministicAvatar(seed) {
  const raw = String(seed || 'SE').trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % AVATAR_PRESETS.length;
  return AVATAR_PRESETS[index].dataUri;
}
