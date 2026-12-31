import React, { useState, useEffect, useMemo } from 'react';
import {
  MAP_CONFIG,
  SARAWAK_GEOM,
  SABAH_DISTRICTS,
  LABUAN_GEOM,
  MAINLAND_COASTLINE_PATH,
  TRANSMISSION_GRID,
  TOWN_NODES,
  MAP_PINS
} from '../../../utils/sabahMapGeoData';

const [VB_X, VB_Y, VB_W, VB_H] = MAP_CONFIG.viewBox.split(/\s+/).map(Number);
const VIEW_CENTER_X = VB_X + VB_W / 2;
const VIEW_CENTER_Y = VB_Y + VB_H / 2;
const MOBILE_TARGET_Y = 102;

export function SabahInteractiveMap({
  selectedProjectId,
  onSelectProject,
  projects = [],
  isDark = false
}) {
  const [zoom, setZoom] = useState(1);
  const [focusedPin, setFocusedPin] = useState(null); // { id, x, y }
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const projectById = useMemo(
    () => new Map((projects || []).map(p => [p.id, p])),
    [projects]
  );

  const camera = useMemo(() => {
    if (!selectedProjectId) {
      return {
        scale: zoom,
        tx: VIEW_CENTER_X * (1 - zoom),
        ty: VIEW_CENTER_Y * (1 - zoom),
      };
    }

    const matchingPins = MAP_PINS.filter(p => p.id === selectedProjectId);
    if (matchingPins.length === 0) {
      return {
        scale: zoom,
        tx: VIEW_CENTER_X * (1 - zoom),
        ty: VIEW_CENTER_Y * (1 - zoom),
      };
    }

    const exactClicked = focusedPin && focusedPin.id === selectedProjectId ? focusedPin : null;
    const multiPinFromChip = !exactClicked && matchingPins.length > 1;
    const pinX = exactClicked
      ? exactClicked.x
      : matchingPins.reduce((sum, p) => sum + p.x, 0) / matchingPins.length;
    const pinY = exactClicked
      ? exactClicked.y
      : matchingPins.reduce((sum, p) => sum + p.y, 0) / matchingPins.length;

    const baseScale = multiPinFromChip ? 1.65 : 2.05;
    const scale = Math.min(3.0, Number((baseScale * zoom).toFixed(2)));
    const targetX = VIEW_CENTER_X;
    const targetY = isMobile ? MOBILE_TARGET_Y : VIEW_CENTER_Y;

    return {
      scale,
      tx: targetX - pinX * scale,
      ty: targetY - pinY * scale,
    };
  }, [selectedProjectId, focusedPin, isMobile, zoom]);

  const handleZoomIn = () => setZoom(z => Math.min(2.2, Number((z + 0.3).toFixed(1))));
  const handleZoomOut = () => setZoom(z => Math.max(1, Number((z - 0.3).toFixed(1))));
  const handleResetZoom = () => {
    setZoom(1);
    setFocusedPin(null);
  };

  return (
    <div className="flex-1 w-full h-full min-h-[58dvh] lg:min-h-0 relative bg-[#EEF3F7] dark:bg-slate-900/90 overflow-hidden flex items-center justify-center">
      <div className="w-full h-full flex items-center justify-center p-2 lg:p-5">
        <svg
          viewBox={MAP_CONFIG.viewBox}
          className="w-full h-full select-none"
          style={{ maxHeight: '100%', maxWidth: '100%' }}
          onClick={() => {
            if (selectedProjectId) onSelectProject(null);
          }}
        >
          <defs>
            <filter id="pinShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#000000" floodOpacity="0.3" />
            </filter>
            <filter id="badgeShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.2" />
            </filter>
          </defs>

          {/* Animated Camera Group (zooms smoothly to selected pin and back out on close) */}
          <g
            style={{
              transform: `translate(${camera.tx.toFixed(1)}px, ${camera.ty.toFixed(1)}px) scale(${camera.scale.toFixed(3)})`,
              transformBox: 'view-box',
              transformOrigin: '0px 0px',
              transition: 'transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >

          {/* ── 1. Sarawak Enclave (Northern Sarawak / Lawas) ── */}
          <path
            d={SARAWAK_GEOM.path}
            fill={isDark ? SARAWAK_GEOM.darkFill : SARAWAK_GEOM.fill}
            stroke={isDark ? '#334155' : '#FFFFFF'}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* ── 2. Individual Sabah District Boundaries (27 Districts) ── */}
          <g id="sabah-districts">
            {SABAH_DISTRICTS.map((d) => (
              <path
                key={d.id}
                d={d.path}
                fill={isDark ? d.darkFill : d.fill}
                stroke={isDark ? '#334155' : '#FFFFFF'}
                strokeWidth="1.0"
                strokeLinejoin="round"
              />
            ))}
            {/* Labuan Island */}
            <ellipse
              cx={LABUAN_GEOM.cx}
              cy={LABUAN_GEOM.cy}
              rx={LABUAN_GEOM.rx}
              ry={LABUAN_GEOM.ry}
              fill={isDark ? LABUAN_GEOM.darkFill : LABUAN_GEOM.fill}
              stroke={isDark ? '#94A3B8' : '#FFFFFF'}
              strokeWidth="1.2"
            />
          </g>

          {/* ── 3. Crisp Outer Coastline ── */}
          <path
            d={MAINLAND_COASTLINE_PATH}
            fill="none"
            stroke={isDark ? '#94A3B8' : '#FFFFFF'}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />

          {/* ── 4. Regional Watermark Labels ── */}
          <text
            x={MAP_CONFIG.labels.westCoast.x}
            y={MAP_CONFIG.labels.westCoast.y}
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={isDark ? '#4ADE80' : '#15803D'}
            opacity="0.9"
            letterSpacing="1"
          >
            {MAP_CONFIG.labels.westCoast.text}
          </text>
          <text
            x={MAP_CONFIG.labels.eastCoast.x}
            y={MAP_CONFIG.labels.eastCoast.y}
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={isDark ? '#60A5FA' : '#1D4ED8'}
            opacity="0.9"
            letterSpacing="1"
          >
            {MAP_CONFIG.labels.eastCoast.text}
          </text>
          <text
            x={MAP_CONFIG.labels.sarawak.x}
            y={MAP_CONFIG.labels.sarawak.y}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="800"
            fill={isDark ? '#94A3B8' : '#64748B'}
            opacity="0.85"
            letterSpacing="0.8"
          >
            {MAP_CONFIG.labels.sarawak.text}
          </text>

          {/* ── 5. Transmission Grid (132 kV Green Distribution Lines) ── */}
          {TRANSMISSION_GRID.lines132kV.map((line) => (
            <path
              key={line.id}
              d={line.d}
              fill="none"
              stroke="#16A34A"
              strokeWidth={line.isFeeder ? '1.6' : '2'}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* ── 6. Transmission Backbone (275 kV Red Solid Line) ── */}
          <path
            d={TRANSMISSION_GRID.line275kV}
            fill="none"
            stroke="#DC2626"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* ── 7. Future Strategic Grid Interconnections (Red Dashed) ── */}
          {TRANSMISSION_GRID.futureLinks.map((link) => (
            <g key={link.id}>
              <path
                d={link.d}
                fill="none"
                stroke="#DC2626"
                strokeWidth="2.2"
                strokeDasharray="5 4"
                strokeLinecap="round"
              />
              <text
                x={link.labelPos.x}
                y={link.labelPos.y}
                textAnchor={link.textAnchor || 'start'}
                fontSize={link.fontSize || 7}
                fontWeight="700"
                fill={isDark ? '#FCA5A5' : (link.color || '#DC2626')}
                stroke={isDark ? '#0B1120' : '#FFFFFF'}
                strokeWidth="2.2"
                strokeLinejoin="round"
                paintOrder="stroke fill"
              >
                {link.label}
              </text>
            </g>
          ))}

          {/* ── 8. Power Flow Arrow (~340 MW West → East) ── */}
          <g transform={`translate(${TRANSMISSION_GRID.powerFlowArrow.x}, ${TRANSMISSION_GRID.powerFlowArrow.y})`}>
            <polygon
              points="0,-8 41,-8 41,-13 54,0 41,13 41,8 0,8"
              fill="#FFFFFF"
              stroke="#334155"
              strokeWidth="1.3"
              filter="url(#pinShadow)"
            />
            <text
              x="21.5"
              y="2.8"
              textAnchor="middle"
              fontSize="7.6"
              fontWeight="900"
              fill="#0F172A"
            >
              {TRANSMISSION_GRID.powerFlowArrow.label}
            </text>
          </g>

          {/* ── 9. Offshore Mutiara Gas Cluster ── */}
          <g transform={`translate(${TRANSMISSION_GRID.offshoreGas.x}, ${TRANSMISSION_GRID.offshoreGas.y})`}>
            <polygon points="0,-8 8,0 0,8 -8,0" fill="#EA580C" stroke={isDark ? '#FDBA74' : '#C2410C'} strokeWidth="1.2" />
            <text
              x="12"
              y="-1"
              fontSize="8.5"
              fontWeight="800"
              fill={isDark ? '#FB923C' : '#C2410C'}
              stroke={isDark ? '#0B1120' : 'none'}
              strokeWidth={isDark ? '2' : '0'}
              strokeLinejoin="round"
              paintOrder="stroke fill"
            >
              {TRANSMISSION_GRID.offshoreGas.name}
            </text>
            <text
              x="12"
              y="9"
              fontSize="7.5"
              fontWeight="700"
              fill={isDark ? '#FDBA74' : '#C2410C'}
              stroke={isDark ? '#0B1120' : 'none'}
              strokeWidth={isDark ? '2' : '0'}
              strokeLinejoin="round"
              paintOrder="stroke fill"
            >
              {TRANSMISSION_GRID.offshoreGas.capacity}
            </text>
          </g>

          {/* ── 10. Town & Substation Nodes with High-Contrast Halo ── */}
          {TOWN_NODES.map((t, idx) => (
            <g key={`town-${idx}`}>
              <circle
                cx={t.x}
                cy={t.y}
                r="3.2"
                fill={isDark ? '#F8FAFC' : '#FFFFFF'}
                stroke={isDark ? '#0F172A' : '#334155'}
                strokeWidth="1.3"
              />
              <text
                x={t.x + t.dx}
                y={t.y + t.dy}
                textAnchor={t.anchor}
                fontSize="8.5"
                fontWeight="800"
                fill={isDark ? '#F8FAFC' : '#1E293B'}
                stroke={isDark ? '#0B1120' : '#FFFFFF'}
                strokeWidth={isDark ? '3' : '2.6'}
                strokeLinejoin="round"
                paintOrder="stroke fill"
                className="pointer-events-none select-none"
              >
                {t.name}
              </text>
            </g>
          ))}

          {/* ── 12. Interactive Generation Project Pins (1 to 7) ── */}
          {MAP_PINS.map((pin, idx) => {
            const isSelected = selectedProjectId === pin.id;
            const proj = projectById.get(pin.id);
            const pinTitle = proj ? `${pin.num}. ${proj.name} (${proj.capacity})` : `Pin ${pin.num}`;
            return (
              <g
                key={`pin-${idx}-${pin.id}`}
                transform={`translate(${pin.x}, ${pin.y})`}
                className="cursor-pointer group"
                onClick={(e) => {
                  e.stopPropagation();
                  const isSamePin =
                    selectedProjectId === pin.id &&
                    (!focusedPin ||
                      (focusedPin.id === pin.id && focusedPin.x === pin.x && focusedPin.y === pin.y));
                  if (isSamePin) {
                    setFocusedPin(null);
                    onSelectProject(null);
                    return;
                  }
                  setFocusedPin({ id: pin.id, x: pin.x, y: pin.y });
                  onSelectProject(pin.id);
                }}
              >
                <title>{pinTitle}</title>
                {/* Generous touch target */}
                <circle cx="0" cy="0" r="21" fill="transparent" />

                {/* Selection Pulsing Ring */}
                {isSelected && (
                  <g className="pointer-events-none">
                    <circle cx="0" cy="0" r="17" fill={pin.color} opacity="0.3" className="animate-ping" />
                    <circle cx="0" cy="0" r="14.5" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
                  </g>
                )}

                {/* Main Pin Circle */}
                <circle
                  cx="0"
                  cy="0"
                  r={isSelected ? 12.5 : 10.5}
                  fill={pin.color}
                  stroke="#FFFFFF"
                  strokeWidth={isSelected ? 2.5 : 2}
                  filter="url(#pinShadow)"
                  className="transition-all duration-150 group-hover:brightness-125 group-hover:stroke-slate-100 pointer-events-none"
                />

                {/* Pin Number */}
                <text
                  x="0"
                  y="3.7"
                  textAnchor="middle"
                  fontSize={isSelected ? '10.5' : '9.5'}
                  fontWeight="900"
                  fill="#FFFFFF"
                  className="pointer-events-none select-none"
                >
                  {pin.num}
                </text>
              </g>
            );
          })}
          </g>

          {/* ── Fixed Top-Right Legend Box (fades smoothly while zoomed into a pin) ── */}
          <g
            transform="translate(258, 16)"
            className="pointer-events-none"
            style={{
              opacity: selectedProjectId ? 0 : 1,
              transition: 'opacity 0.25s ease',
            }}
          >
            <line x1="0" y1="5" x2="16" y2="5" stroke="#DC2626" strokeWidth="2.4" />
            <text x="20" y="8" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>275 kV</text>

            <line x1="62" y1="5" x2="78" y2="5" stroke="#16A34A" strokeWidth="2.2" />
            <text x="82" y="8" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>132 kV</text>

            <line x1="124" y1="5" x2="140" y2="5" stroke="#DC2626" strokeWidth="2.2" strokeDasharray="3 2" />
            <text x="144" y="8" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>Future link</text>

            <circle cx="8" cy="22" r="4.5" fill="#0F172A" stroke={isDark ? '#94A3B8' : 'none'} strokeWidth={isDark ? '1.2' : '0'} />
            <text x="16" y="25" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>Gas</text>

            <circle cx="50" cy="22" r="4.5" fill="#D97706" />
            <text x="58" y="25" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>Solar</text>

            <circle cx="92" cy="22" r="4.5" fill="#2563EB" />
            <text x="100" y="25" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>Hydro</text>

            <circle cx="136" cy="22" r="4.5" fill="#059669" />
            <text x="144" y="25" fontSize="8.5" fontWeight="700" fill={isDark ? '#E2E8F0' : '#334155'}>Conversion</text>
          </g>
        </svg>
      </div>

      {/* Tap Pin Hint */}
      <div className="sticky lg:absolute top-3 left-3 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md rounded-xl px-3 py-1.5 text-[11.5px] sm:text-xs font-bold text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 shadow-sm flex items-center gap-2 pointer-events-none z-10 w-fit hidden lg:flex">
        <svg className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        <span>Tap any pin for project details</span>
      </div>

      {/* Zoom Controls (fixed inside map viewport) */}
      <div className="fixed lg:absolute bottom-5 right-4 lg:bottom-4 lg:right-4 z-20 flex flex-col gap-1.5 bg-white/95 dark:bg-slate-800/95 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-1 shadow-lg">
        <button
          type="button"
          onClick={handleZoomIn}
          disabled={zoom >= 2.2}
          aria-label="Zoom in map"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 font-black text-base disabled:opacity-40 active:scale-90 transition"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleResetZoom}
          aria-label="Reset map zoom"
          className="w-9 h-7 rounded-lg flex items-center justify-center text-[10px] font-extrabold text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 tabular-nums"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={zoom <= 1}
          aria-label="Zoom out map"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 font-black text-base disabled:opacity-40 active:scale-90 transition"
        >
          −
        </button>
      </div>
    </div>
  );
}
