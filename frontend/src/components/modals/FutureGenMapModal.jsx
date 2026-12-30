import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import {
  FUTURE_GEN_STATS,
  BRIDGING_CAPACITY,
  PIPELINE_STAGES,
  FUEL_TYPE_CONFIG
} from '../../utils/futureGenData';
import {
  loadFutureGenProjects,
  syncFutureGenProjects,
  saveFutureGenProject,
  resetFutureGenProjects
} from '../../services/futureGenService';
import {
  EASE_OUT_EXPO,
  MODAL_BACKDROP,
  MODAL_SHEET,
  SPRING_PILL
} from '../../utils/motionConfig';
import { StaffWatermarkOverlay } from '../ui';
import { formatStaffWatermark } from '../../utils/imageUtils';
import {
  SabahInteractiveMap,
  ProjectBreakdownCard,
  PipelineStagesView,
  BridgingCapacityView
} from './future-gen';

export function FutureGenMapModal({ isOpen, onClose, isDark = false, user = null }) {
  const [activeTab, setActiveTab] = useState('map'); // 'map' | 'pipeline' | 'bridging'
  const [projects, setProjects] = useState(() => loadFutureGenProjects());
  const [selectedProjectId, setSelectedProjectId] = useState(null); // Click-to-reveal details
  const isAdmin = user?.role === 'Admin';

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    syncFutureGenProjects().then(next => {
      if (!cancelled && Array.isArray(next)) setProjects(next);
    });
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (selectedProjectId) {
          setSelectedProjectId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, selectedProjectId]);

  const selectedProject = selectedProjectId
    ? projects.find(p => p.id === selectedProjectId) || null
    : null;
  const selectedFuel = selectedProject
    ? (FUEL_TYPE_CONFIG[selectedProject.fuelType] || FUEL_TYPE_CONFIG.gas)
    : FUEL_TYPE_CONFIG.gas;

  const handleSelectProjectAndViewMap = (projectId) => {
    setSelectedProjectId(projectId);
    setActiveTab('map');
  };

  const handleNextProject = () => {
    if (!projects.length) return;
    const idx = selectedProjectId ? projects.findIndex(p => p.id === selectedProjectId) : -1;
    const nextIdx = (idx + 1) % projects.length;
    setSelectedProjectId(projects[nextIdx].id);
  };

  const handlePrevProject = () => {
    if (!projects.length) return;
    const idx = selectedProjectId ? projects.findIndex(p => p.id === selectedProjectId) : 0;
    const prevIdx = (idx - 1 + projects.length) % projects.length;
    setSelectedProjectId(projects[prevIdx].id);
  };

  const handleSaveProject = async (updated) => {
    const next = await saveFutureGenProject(updated);
    setProjects(next);
  };

  const handleResetProjects = () => {
    const next = resetFutureGenProjects();
    setProjects(next);
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="future-gen-backdrop"
          {...MODAL_BACKDROP}
          className="fixed inset-0 z-[120] flex justify-center bg-slate-950/70"
          onClick={onClose}
        >
          <m.div
            key="future-gen-sheet"
            {...MODAL_SHEET}
            className="app-shell-frame h-[100dvh] flex flex-col bg-slate-50 dark:bg-slate-900 shadow-2xl relative overflow-hidden border-x border-slate-200/60 dark:border-slate-800 text-slate-900 dark:text-slate-100 antialiased"
            onClick={e => e.stopPropagation()}
          >
            {/* Background Topo */}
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

            {/* Header Bar */}
            <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 pb-3 pt-[max(env(safe-area-inset-top),14px)] shadow-xs z-20 relative shrink-0 antialiased">
              <div className="max-w-6xl mx-auto flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-90 flex items-center justify-center text-slate-700 dark:text-slate-300 transition-all duration-150 shrink-0 border border-slate-200/60 dark:border-slate-700/60"
                    aria-label="Back to Dictionary"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>

                  <div className="flex-1 text-center min-w-0">
                    <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight truncate">
                      Future Generation Map
                    </h1>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-90 flex items-center justify-center text-slate-700 dark:text-slate-300 transition-all duration-150 shrink-0 border border-slate-200/60 dark:border-slate-700/60"
                    aria-label="Close modal"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* View Mode Switcher */}
                <div className="w-full max-w-lg mx-auto flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                  {[
                    ['map', 'Sabah Map'],
                    ['pipeline', `Pipeline (${projects.length})`],
                    ['bridging', 'East Coast'],
                  ].map(([tabKey, tabLabel]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setActiveTab(tabKey)}
                      className={`relative flex-1 min-h-[36px] py-1.5 px-2 rounded-lg text-xs sm:text-[13px] font-bold transition-colors duration-150 active:scale-[0.98] flex items-center justify-center gap-1.5 ${
                        activeTab === tabKey
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
                      }`}
                    >
                      {activeTab === tabKey && (
                        <m.span
                          layoutId="future-gen-tab-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-xs"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 tabular-nums">{tabLabel}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Content Body (Top 4 KPI cards removed per launch feedback) */}
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === 'map' && (
                <m.div
                  key="future-tab-map"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex-1 flex flex-col lg:flex-row min-h-0 relative overflow-hidden"
                >
                  {/* ── Map Viewport (Full screen on mobile, 55% split on desktop) ── */}
                  <div className="w-full lg:w-[55%] flex-1 h-full min-h-0 flex flex-col relative overflow-hidden bg-[#EEF3F7] dark:bg-slate-950/60 lg:border-r border-slate-200/80 dark:border-slate-800">
                    <SabahInteractiveMap
                      selectedProjectId={selectedProjectId}
                      onSelectProject={setSelectedProjectId}
                      projects={projects}
                      isDark={isDark}
                    />
                    <StaffWatermarkOverlay text={formatStaffWatermark(user)} />
                  </div>

                  {/* ── Mobile Slide-Up Bottom Sheet (shown ONLY when a pin is clicked) ── */}
                  <AnimatePresence>
                    {selectedProject && (
                      <m.div
                        key="mobile-breakdown-sheet"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="lg:hidden fixed inset-0 z-30 bg-slate-950/40 flex flex-col justify-end"
                        onClick={() => setSelectedProjectId(null)}
                      >
                        <m.div
                          initial={{ y: '100%' }}
                          animate={{ y: 0 }}
                          exit={{ y: '100%' }}
                          transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                          className="max-h-[72dvh] rounded-t-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xl border-t border-slate-200 dark:border-slate-700 flex flex-col"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="flex justify-center pt-2 pb-1 shrink-0">
                            <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
                          </div>
                          <ProjectBreakdownCard
                            selectedProject={selectedProject}
                            selectedFuel={selectedFuel}
                            totalProjects={projects.length}
                            onPrev={handlePrevProject}
                            onNext={handleNextProject}
                            onCloseDetail={() => setSelectedProjectId(null)}
                            isAdmin={isAdmin}
                            onSaveProject={handleSaveProject}
                          />
                        </m.div>
                      </m.div>
                    )}
                  </AnimatePresence>

                  {/* ── Desktop Intelligence Sidebar & Breakdown Panel ── */}
                  <div className="hidden lg:flex lg:w-[45%] lg:shrink-0 flex-col bg-white dark:bg-slate-900 overflow-y-auto custom-scrollbar">
                    {/* Desktop Project Selector Chips */}
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between gap-2">
                        <span>Generation Projects</span>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-slate-400">{projects.length} Pins</span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={handleResetProjects}
                              className="text-[10.5px] font-bold text-slate-400 hover:text-rose-600 transition"
                              title="Reset project edits to default"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {projects.map(p => {
                          const isSel = p.id === selectedProjectId;
                          const fuel = FUEL_TYPE_CONFIG[p.fuelType] || FUEL_TYPE_CONFIG.gas;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedProjectId(isSel ? null : p.id)}
                              className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left transition-all duration-150 active:scale-[0.97] border ${
                                isSel
                                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 dark:border-rose-700 text-rose-950 dark:text-rose-100 ring-1 ring-rose-500/20'
                                  : 'bg-white dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <span
                                className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shrink-0 tabular-nums"
                                style={{ backgroundColor: fuel?.color || '#0F172A' }}
                              >
                                {p.pinNumber}
                              </span>
                              <span className="text-xs font-bold whitespace-nowrap">{p.name}</span>
                              <span className={`text-[11px] font-extrabold tabular-nums whitespace-nowrap ${isSel ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                {p.capacity}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Click-to-Reveal Breakdown or Empty Prompt */}
                    <div className="flex-1 flex flex-col min-h-0">
                      {selectedProject ? (
                        <ProjectBreakdownCard
                          selectedProject={selectedProject}
                          selectedFuel={selectedFuel}
                          totalProjects={projects.length}
                          onPrev={handlePrevProject}
                          onNext={handleNextProject}
                          onCloseDetail={() => setSelectedProjectId(null)}
                          isAdmin={isAdmin}
                          onSaveProject={handleSaveProject}
                        />
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center px-8 py-12 space-y-2.5">
                          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                          </div>
                          <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">
                            Select a Project Pin
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                            Click any numbered pin on the Sabah Grid Map or pick a project chip above to view its breakdown.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </m.div>
              )}

              {/* Pipeline Table View */}
              {activeTab === 'pipeline' && (
                <m.div
                  key="future-tab-pipeline"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex-1 flex flex-col min-h-0 overflow-hidden"
                >
                  <PipelineStagesView
                    pipelineStages={PIPELINE_STAGES}
                    projects={projects}
                    fuelConfig={FUEL_TYPE_CONFIG}
                    onSelectProject={handleSelectProjectAndViewMap}
                  />
                </m.div>
              )}

              {/* East Coast Bridging Capacity View */}
              {activeTab === 'bridging' && (
                <m.div
                  key="future-tab-bridging"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex-1 flex flex-col min-h-0 overflow-hidden"
                >
                  <BridgingCapacityView
                    bridgingCapacity={BRIDGING_CAPACITY}
                    eastCoastStats={FUTURE_GEN_STATS.eastCoast}
                  />
                </m.div>
              )}
            </AnimatePresence>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
