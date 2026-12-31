import React, { memo } from 'react';
import {
  MAP_CONFIG,
  SABAH_DISTRICTS,
  LABUAN_GEOM,
  MAINLAND_COASTLINE_PATH,
  TRANSMISSION_GRID,
  TOWN_NODES,
  MAP_PINS,
} from '../../utils/sabahMapGeoData';

const KEY_HUB_NAMES = new Set([
  'Kota Kinabalu',
  'Kudat',
  'Beaufort',
  'Upper Padas',
  'Sandakan',
  'Lahad Datu',
  'Tawau',
]);

function SabahGridBlueprintBgComponent({ isDark = false }) {
  const districtWestFill = isDark ? '#0f222d' : '#dff0e8';
  const districtEastFill = isDark ? '#0c1b2c' : '#dfeaf6';
  const districtStroke = isDark ? '#1f3d4f' : '#ffffff';
  const coastStroke = isDark ? '#34d399' : '#059669';
  const base132 = isDark ? '#164e4b' : '#99d5c8';
  const flow132 = isDark ? '#34d399' : '#14b8a6';
  const base275 = isDark ? '#0e7490' : '#0d9488';
  const flow275 = isDark ? '#5eead4' : '#059669';
  const futureColor = isDark ? '#fbbf24' : '#d97706';
  const hubCore = isDark ? '#6ee7b7' : '#059669';
  const hubRing = isDark ? '#34d399' : '#10b981';
  const nodeFill = isDark ? '#94a3b8' : '#64748b';

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none"
    >
      {/* ── Ambient Radial Glows behind West & East Coast Grid Hubs ── */}
      <div
        className="login-hero-bg-layer absolute -top-28 right-[18%] w-[520px] h-[520px] rounded-full blur-3xl"
        style={{
          opacity: isDark ? 1 : 0,
          background: 'radial-gradient(circle, rgba(16,185,129,0.16) 0%, rgba(16,185,129,0) 70%)',
        }}
      />
      <div
        className="login-hero-bg-layer absolute bottom-[-140px] right-[2%] w-[580px] h-[580px] rounded-full blur-3xl"
        style={{
          opacity: isDark ? 1 : 0,
          background: 'radial-gradient(circle, rgba(45,212,191,0.12) 0%, rgba(45,212,191,0) 70%)',
        }}
      />
      <div
        className="login-hero-bg-layer absolute -top-24 right-[16%] w-[540px] h-[540px] rounded-full blur-3xl"
        style={{
          opacity: isDark ? 0 : 1,
          background: 'radial-gradient(circle, rgba(16,185,129,0.14) 0%, rgba(16,185,129,0) 70%)',
        }}
      />
      <div
        className="login-hero-bg-layer absolute bottom-[-120px] right-[0%] w-[560px] h-[560px] rounded-full blur-3xl"
        style={{
          opacity: isDark ? 0 : 1,
          background: 'radial-gradient(circle, rgba(14,165,233,0.11) 0%, rgba(14,165,233,0) 70%)',
        }}
      />

      {/* ── Architectural Blueprint Drafting Grid ── */}
      <svg
        className="absolute inset-0 w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          maskImage: 'radial-gradient(ellipse 85% 90% at 72% 52%, #000 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 85% 90% at 72% 52%, #000 0%, rgba(0,0,0,0.45) 55%, transparent 100%)',
        }}
      >
        <defs>
          <pattern id="sesi-blueprint-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path
              d="M 48 0 L 0 0 0 48"
              fill="none"
              className="login-svg-theme"
              stroke={isDark ? 'rgba(52,211,153,0.08)' : 'rgba(15,118,110,0.075)'}
              strokeWidth="1"
            />
            <path
              d="M 45 0 L 51 0 M 48 -3 L 48 3"
              fill="none"
              className="login-svg-theme"
              stroke={isDark ? 'rgba(94,234,212,0.18)' : 'rgba(5,150,105,0.16)'}
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sesi-blueprint-grid)" />
      </svg>

      {/* ── Sabah Real 27-District & Live 275 kV / 132 kV Grid SVG ── */}
      <div className="absolute inset-0 lg:left-auto lg:right-[-2%] lg:w-[76%] flex items-center justify-center p-2 sm:p-6 lg:p-8 opacity-90 lg:opacity-100">
        <svg
          viewBox={MAP_CONFIG.viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full max-w-[1180px]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <filter id="sabah-grid-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Layer A — 27 Sabah Districts + Labuan Island */}
          <g>
            {SABAH_DISTRICTS.map((d) => (
              <path
                key={d.id}
                d={d.path}
                fill={d.region === 'east' ? districtEastFill : districtWestFill}
                stroke={districtStroke}
                strokeWidth={isDark ? 0.9 : 1.2}
                strokeLinejoin="round"
                opacity={isDark ? 0.85 : 0.88}
                vectorEffect="non-scaling-stroke"
                className="login-svg-theme"
              />
            ))}
            <ellipse
              cx={LABUAN_GEOM.cx}
              cy={LABUAN_GEOM.cy}
              rx={LABUAN_GEOM.rx}
              ry={LABUAN_GEOM.ry}
              fill={districtWestFill}
              stroke={districtStroke}
              strokeWidth={isDark ? 0.9 : 1.2}
              opacity={isDark ? 0.85 : 0.88}
              vectorEffect="non-scaling-stroke"
              className="login-svg-theme"
            />
          </g>

          {/* Layer B — Crisp Outer Sabah Coastline */}
          <path
            d={MAINLAND_COASTLINE_PATH}
            fill="none"
            stroke={coastStroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
            opacity={isDark ? 0.42 : 0.45}
            vectorEffect="non-scaling-stroke"
            className="login-svg-theme"
          />

          {/* Layer C — Live Animated 132 kV Feeders */}
          <g>
            {TRANSMISSION_GRID.lines132kV.map((line, idx) => (
              <g key={line.id}>
                <path
                  d={line.d}
                  fill="none"
                  stroke={base132}
                  strokeWidth={line.isFeeder ? 1.1 : 1.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isDark ? 0.55 : 0.65}
                  className="login-svg-theme"
                />
                <path
                  d={line.d}
                  fill="none"
                  stroke={flow132}
                  strokeWidth={line.isFeeder ? 1.5 : 1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isDark ? 0.9 : 0.8}
                  className="grid-flow-132kv login-svg-theme"
                  style={{ animationDelay: `${-(idx * 0.65).toFixed(2)}s` }}
                />
              </g>
            ))}
          </g>

          {/* Layer D — Live Animated 275 kV West → East Backbone */}
          <g>
            <path
              d={TRANSMISSION_GRID.line275kV}
              fill="none"
              stroke={base275}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={isDark ? 0.55 : 0.45}
              className="login-svg-theme"
            />
            <path
              d={TRANSMISSION_GRID.line275kV}
              fill="none"
              stroke={flow275}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#sabah-grid-glow)"
              className="grid-flow-275kv login-svg-theme"
            />
            <path
              d={TRANSMISSION_GRID.line275kV}
              fill="none"
              stroke={flow275}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#sabah-grid-glow)"
              opacity="0.85"
              className="grid-flow-275kv login-svg-theme"
              style={{ animationDelay: '-1.9s' }}
            />
          </g>

          {/* Layer E — Future Strategic Interconnections */}
          <g>
            {TRANSMISSION_GRID.futureLinks.map((link, idx) => (
              <path
                key={link.id}
                d={link.d}
                fill="none"
                stroke={futureColor}
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.65"
                className="grid-flow-future login-svg-theme"
                style={{ animationDelay: `${-(idx * 0.9).toFixed(2)}s` }}
              />
            ))}
          </g>

          {/* Layer F — Future Generation Site Markers (Subtle Diamonds) */}
          <g>
            {MAP_PINS.map((pin, idx) => (
              <rect
                key={`gen-${pin.id}-${idx}`}
                x={pin.x - 2.1}
                y={pin.y - 2.1}
                width="4.2"
                height="4.2"
                rx="0.8"
                transform={`rotate(45 ${pin.x} ${pin.y})`}
                fill={isDark ? '#10b981' : '#059669'}
                opacity={isDark ? 0.52 : 0.45}
                className="login-svg-theme"
              />
            ))}
          </g>

          {/* Layer G — Town Nodes & Pulsing Key Substation Beacons */}
          <g>
            {TOWN_NODES.map((town, idx) => {
              const isHub = KEY_HUB_NAMES.has(town.name);
              if (!isHub) {
                return (
                  <circle
                    key={town.name}
                    cx={town.x}
                    cy={town.y}
                    r="1.9"
                    fill={nodeFill}
                    opacity={isDark ? 0.55 : 0.5}
                    className="login-svg-theme"
                  />
                );
              }
              return (
                <g key={town.name}>
                  <circle
                    cx={town.x}
                    cy={town.y}
                    r="4.2"
                    fill="none"
                    stroke={hubRing}
                    strokeWidth="1.4"
                    className="grid-beacon-ring login-svg-theme"
                    style={{ animationDelay: `${-(idx * 0.52).toFixed(2)}s` }}
                  />
                  <circle
                    cx={town.x}
                    cy={town.y}
                    r="3.1"
                    fill={hubCore}
                    filter="url(#sabah-grid-glow)"
                    className="login-svg-theme"
                  />
                  <circle
                    cx={town.x}
                    cy={town.y}
                    r="1.25"
                    fill="#ffffff"
                    opacity={isDark ? 0.92 : 0.85}
                  />
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* ── Minimal Architectural Coordinate Micro-Stamp (Desktop) ── */}
      <div
        className={`login-theme-surface hidden lg:flex items-center gap-2 absolute bottom-12 right-12 text-[10px] font-mono tracking-[0.14em] uppercase opacity-45 ${
          isDark ? 'text-emerald-200' : 'text-slate-700'
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-emerald-400' : 'bg-emerald-600'}`}
        />
        <span>5.98°N · 116.07°E &nbsp;//&nbsp; SABAH 275 kV GRID</span>
      </div>
    </div>
  );
}

export default memo(SabahGridBlueprintBgComponent);
