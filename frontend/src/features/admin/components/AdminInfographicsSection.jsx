import React, { useState, useMemo } from 'react';
import { PostImageSlider } from '../../../components/ui';
import { ImageViewerModal } from '../../../components/modals/ImageViewerModal';
import { CATEGORIES, POSTER_DIVISIONS } from '../../../utils/constants';
import { unpackPosterImages, summarizePosters, filterPosters } from '../../../domain/glossaryModel';
import { deleteInfographic as deleteInfographicService } from '../../glossary/glossaryService';
import { PosterComposerForm } from './infographics/PosterComposerForm';

/**
 * Two-column Posts Studio combining PosterComposerForm on the left and
 * searchable, category/division-filtered published posters on the right.
 */
export default function AdminInfographicsSection({
  infographics,
  onRefreshInfographics,
}) {
  const [editingItem, setEditingItem] = useState(null);
  const [statusFeedback, setStatusFeedback] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedDivision, setSelectedDivision] = useState('All');
  const [viewerData, setViewerData] = useState(null);

  const list = useMemo(
    () => (Array.isArray(infographics) ? infographics : (infographics?.value || [])),
    [infographics],
  );

  const availableCategories = useMemo(
    () => ['All', 'General', ...CATEGORIES.filter(c => c.key !== 'All').map(c => c.key)],
    [],
  );

  const { byCategory: categoryCounts, byDivision: divisionCounts } = useMemo(
    () => summarizePosters(list),
    [list],
  );

  const filteredInfographics = useMemo(
    () => filterPosters(list, { category: selectedCategory, division: selectedDivision, query: searchQuery }),
    [list, selectedCategory, selectedDivision, searchQuery],
  );

  const showStatus = (tone, text, autoClearMs = 4000) => {
    setStatusFeedback({ tone, text });
    if (autoClearMs > 0) {
      setTimeout(() => setStatusFeedback(null), autoClearMs);
    }
  };

  const handleSaved = async (message) => {
    showStatus('ok', message);
    setEditingItem(null);
    if (onRefreshInfographics) await onRefreshInfographics();
  };

  const deleteInfographic = async (id) => {
    if (!window.confirm('Delete this post?')) return;
    try {
      await deleteInfographicService(id);
      if (editingItem?.id === id) setEditingItem(null);
      showStatus('ok', 'Poster deleted.');
    } catch (err) {
      console.warn('Delete poster failed:', err);
      showStatus('err', 'Failed to delete poster.');
    }
    if (onRefreshInfographics) onRefreshInfographics();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start animate-fadeIn">
      <PosterComposerForm
        key={editingItem ? `edit-${editingItem.id}` : 'create'}
        editingItem={editingItem}
        onCancelEdit={() => setEditingItem(null)}
        onSaved={handleSaved}
        externalFeedback={statusFeedback}
      />

      {/* ─── Right: Search, Category Pills & Published Posters ─── */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                Published Posters
              </h3>
              <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 tabular-nums">
                {filteredInfographics.length}
              </span>
            </div>

            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <svg className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search posters..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {availableCategories.map(cat => {
              const count = categoryCounts[cat] || 0;
              if (cat !== 'All' && count === 0) return null;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 inline-flex items-center gap-1.5 shrink-0 border ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`text-[10.5px] px-1.5 py-0.5 rounded-md tabular-nums font-extrabold ${
                      active ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Division Filter Pills */}
          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-1">
              Division:
            </span>
            {['All', ...POSTER_DIVISIONS].map(div => {
              const count = divisionCounts[div] || 0;
              const active = selectedDivision === div;
              return (
                <button
                  key={div}
                  type="button"
                  onClick={() => setSelectedDivision(div)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 inline-flex items-center gap-1.5 border ${
                    active
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{div}</span>
                  <span
                    className={`text-[10.5px] px-1.5 py-0.5 rounded-md tabular-nums font-extrabold ${
                      active
                        ? 'bg-white/20 dark:bg-slate-900/15 text-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Posters Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredInfographics.length === 0 ? (
            <div className="col-span-full text-center py-12 px-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
              <div className="w-11 h-11 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="font-bold text-slate-700 dark:text-slate-200 text-sm">No posters found</p>
              <p className="text-xs text-slate-400">
                {list.length === 0
                  ? 'Use the composer on the left to publish your first infographic.'
                  : 'Try adjusting your search keywords or category filter.'}
              </p>
            </div>
          ) : (
            filteredInfographics.map(item => {
              const allImages = unpackPosterImages(item);
              const hasImages = allImages.length > 0;
              const isEditing = editingItem?.id === item.id;

              return (
                <div
                  key={item.id}
                  className={`group bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden transition-all flex flex-col justify-between ${
                    isEditing
                      ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                      : 'border-slate-200/90 dark:border-slate-800'
                  }`}
                >
                  <div>
                    {hasImages ? (
                      <PostImageSlider
                        images={allImages}
                        title={item.title}
                        aspectRatio="aspect-video"
                        category={item.category}
                        onImageClick={(idx) => setViewerData({ images: allImages, idx })}
                      />
                    ) : (
                      <div className="w-full aspect-video bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                    )}

                    <div className="p-4 space-y-1.5">
                      <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-medium tabular-nums">
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span>
                        {new Date(item.postedAt).toLocaleDateString('en-MY', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                        {item.division && (
                          <span className="font-bold text-slate-600 dark:text-slate-300"> · Posted by {item.division}</span>
                        )}
                      </span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(item);
                          setStatusFeedback(null);
                        }}
                        className="min-h-[34px] px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 text-slate-700 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300 text-xs font-bold rounded-xl transition flex items-center gap-1.5 active:scale-95"
                        title="Edit Poster"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteInfographic(item.id)}
                        className="min-h-[34px] px-3 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-bold rounded-xl transition flex items-center gap-1.5 active:scale-95"
                        title="Delete Poster"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Fullscreen Image Viewer Lightbox Modal */}
      <ImageViewerModal
        isOpen={Boolean(viewerData)}
        onClose={() => setViewerData(null)}
        images={viewerData?.images || []}
        currentIndex={viewerData?.idx || 0}
        onChangeIndex={(newIdx) => setViewerData(prev => prev ? ({ ...prev, idx: newIdx }) : null)}
      />
    </div>
  );
}
