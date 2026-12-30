import React, { useState, useEffect } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { EASE_OUT_EXPO } from '../../../utils/motionConfig';

const WATCH_TONE_CLASSES = {
  rose: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/70 text-rose-900 dark:text-rose-200',
  amber: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200',
  sky: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/70 text-sky-900 dark:text-sky-200',
};

function projectToDraft(project) {
  return {
    id: project.id,
    name: project.name || '',
    capacity: project.capacity || '',
    cod: project.cod || '',
    location: project.location || '',
    equity: project.equity || '',
    plantType: project.plantType || '',
    stage: project.stage || '',
    status: project.status || '',
    watchTitle: project.watchItem?.title || '',
    watchText: project.watchItem?.text || '',
    watchTone: project.watchItem?.tone || 'amber',
  };
}

/**
 * Detailed card for the selected Sabah generation pin, showing deduplicated
 * metrics, status/way forward, semantic watch item alerts, and optional Admin editing.
 */
export function ProjectBreakdownCard({
  selectedProject,
  selectedFuel,
  totalProjects,
  onPrev,
  onNext,
  onCloseDetail,
  isAdmin = false,
  onSaveProject,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(() => (selectedProject ? projectToDraft(selectedProject) : null));

  useEffect(() => {
    setIsEditing(false);
    setDraft(selectedProject ? projectToDraft(selectedProject) : null);
  }, [selectedProject?.id]);

  if (!selectedProject) return null;

  const watchTone = selectedProject.watchItem?.tone || 'amber';
  const watchClass = WATCH_TONE_CLASSES[watchTone] || WATCH_TONE_CLASSES.amber;
  const stageLabel = selectedProject.stageCategory === 'contracting'
    ? 'Contracting & FC'
    : selectedProject.stageCategory === 'feasibility'
    ? 'Feasibility'
    : (selectedProject.stage || 'Pipeline');

  const handleSave = async (e) => {
    e.preventDefault();
    if (!onSaveProject || !draft) return;
    setSaving(true);
    try {
      await onSaveProject({
        id: selectedProject.id,
        name: draft.name,
        capacity: draft.capacity,
        cod: draft.cod,
        location: draft.location,
        equity: draft.equity,
        plantType: draft.plantType,
        stage: draft.stage,
        status: draft.status,
        watchItem: draft.watchTitle.trim() || draft.watchText.trim()
          ? {
              badge: selectedProject.watchItem?.badge || 'Update',
              title: draft.watchTitle.trim(),
              text: draft.watchText.trim(),
              tone: draft.watchTone,
            }
          : null,
      });
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-[13px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-slate-900 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)] z-20 custom-scrollbar flex flex-col justify-start">
      {/* Drawer Handle & Controls */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[11px] font-black tabular-nums shrink-0"
            style={{ backgroundColor: selectedFuel?.color || '#0F172A' }}
          >
            {selectedProject.pinNumber}
          </span>
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
            Project Breakdown
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAdmin && onSaveProject && !isEditing && (
            <button
              type="button"
              onClick={() => {
                setDraft(projectToDraft(selectedProject));
                setIsEditing(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 text-xs font-bold transition active:scale-95"
            >
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={onPrev}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 active:scale-90 transition-all duration-150"
            title="Previous project"
            aria-label="Previous project"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 px-1 tabular-nums">
            {selectedProject.pinNumber}/{totalProjects}
          </span>
          <button
            type="button"
            onClick={onNext}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 active:scale-90 transition-all duration-150"
            title="Next project"
            aria-label="Next project"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
          {onCloseDetail && (
            <button
              type="button"
              onClick={onCloseDetail}
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-300 active:scale-90 transition"
              title="Close details"
              aria-label="Close project details"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {isEditing && draft ? (
        <form onSubmit={handleSave} className="pt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Project Name</span>
              <input className={inputClass} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} required />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Plant Type</span>
              <input className={inputClass} value={draft.plantType} onChange={e => setDraft({ ...draft, plantType: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Capacity</span>
              <input className={inputClass} value={draft.capacity} onChange={e => setDraft({ ...draft, capacity: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Target COD</span>
              <input className={inputClass} value={draft.cod} onChange={e => setDraft({ ...draft, cod: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Location</span>
              <input className={inputClass} value={draft.location} onChange={e => setDraft({ ...draft, location: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Equity</span>
              <input className={inputClass} value={draft.equity} onChange={e => setDraft({ ...draft, equity: e.target.value })} />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Stage</span>
            <input className={inputClass} value={draft.stage} onChange={e => setDraft({ ...draft, stage: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Status &amp; Way Forward</span>
            <textarea rows={3} className={inputClass} value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value })} />
          </label>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Watch Item Alert (Optional)</span>
              <select
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                value={draft.watchTone}
                onChange={e => setDraft({ ...draft, watchTone: e.target.value })}
              >
                <option value="amber">Amber</option>
                <option value="rose">Rose</option>
                <option value="sky">Sky</option>
              </select>
            </div>
            <input className={inputClass} placeholder="Alert headline (leave blank to clear)" value={draft.watchTitle} onChange={e => setDraft({ ...draft, watchTitle: e.target.value })} />
            <textarea rows={2} className={inputClass} placeholder="Alert details" value={draft.watchText} onChange={e => setDraft({ ...draft, watchText: e.target.value })} />
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={selectedProject.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
          >
            <div className="pt-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg sm:text-xl lg:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    {selectedProject.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {stageLabel}
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedProject.plantType}
                </p>
              </div>
            </div>

            {/* Key Project Parameters Grid */}
            <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs tabular-nums">
              <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Capacity</div>
                <div className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">{selectedProject.capacity}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Target COD</div>
                <div className="text-sm sm:text-base font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{selectedProject.cod}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Location</div>
                <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 truncate" title={`${selectedProject.location} (${selectedProject.region})`}>
                  {selectedProject.location}
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Equity</div>
                <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 truncate">{selectedProject.equity || 'SE 100%'}</div>
              </div>
            </div>

            {/* Status and Way Forward */}
            <div className="mt-3 text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700/60">
              <span className="font-extrabold text-slate-900 dark:text-white">Status &amp; Way Forward: </span>
              {selectedProject.status}
            </div>

            {/* Watch Item Highlight Alert or On-Track Indicator */}
            {selectedProject.watchItem ? (
              <div className={`mt-3 border rounded-xl p-3.5 flex items-start gap-2.5 ${watchClass}`}>
                <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-black">
                    {selectedProject.watchItem.badge ? `${selectedProject.watchItem.badge}: ` : ''}{selectedProject.watchItem.title}
                  </div>
                  <p className="text-xs mt-0.5 opacity-90 leading-snug">
                    {selectedProject.watchItem.text}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    On track for {selectedProject.cod} delivery
                  </span>
                </div>
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md shrink-0">
                  No Critical Blockers
                </span>
              </div>
            )}
          </m.div>
        </AnimatePresence>
      )}
    </div>
  );
}
