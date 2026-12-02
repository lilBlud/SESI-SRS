import React, { useState, useCallback } from 'react';
import { CATEGORIES, POSTER_DIVISIONS } from '../../../../utils/constants';
import { compressImage, ensureCompressed } from '../../../../utils/imageCompression';
import { unpackPosterImages } from '../../../../domain/glossaryModel';
import { saveInfographic as saveInfographicService } from '../../../glossary/glossaryService';

/**
 * Sticky form composer for publishing or editing an infographic poster and ordering its slides.
 */
export function PosterComposerForm({
  editingItem = null,
  onCancelEdit,
  onSaved,
  externalFeedback = null,
}) {
  const isEditing = Boolean(editingItem);
  const [title, setTitle] = useState(() => editingItem?.title || '');
  const [description, setDescription] = useState(() => editingItem?.description || '');
  const [category, setCategory] = useState(() => editingItem?.category || 'General');
  const [division, setDivision] = useState(() => (editingItem ? (editingItem.division || '') : 'SRS'));
  const [images, setImages] = useState(() => (editingItem ? unpackPosterImages(editingItem) : []));
  const [localFeedback, setLocalFeedback] = useState(null);
  const [posting, setPosting] = useState(false);

  const feedback = localFeedback || externalFeedback;

  const showLocalStatus = (tone, text, autoClearMs = 4000) => {
    setLocalFeedback({ tone, text });
    if (autoClearMs > 0) {
      setTimeout(() => setLocalFeedback(null), autoClearMs);
    }
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    if (images.length + files.length > 10) {
      showLocalStatus('err', `Maximum 10 images per post (already selected ${images.length}).`);
      return;
    }
    showLocalStatus('warn', 'Optimizing selected images...', 0);
    const compressed = await Promise.all(files.map(compressImage));
    const valid = compressed.filter(Boolean);
    setImages(prev => [...prev, ...valid].slice(0, 10));
    setLocalFeedback(null);
    e.target.value = '';
  };

  const removeImage = (idx) => {
    setImages(prev => prev.filter((_, i) => i !== idx));
  };

  const moveImage = (idx, direction) => {
    const targetIdx = idx + direction;
    setImages(prev => {
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const setAsCover = (idx) => {
    if (idx <= 0) return;
    setImages(prev => {
      if (idx >= prev.length) return prev;
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.unshift(picked);
      return copy;
    });
  };

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      showLocalStatus('err', 'Title is required.');
      return;
    }
    if (!division) {
      showLocalStatus('err', 'Please select the posting division.');
      return;
    }
    if (images.length === 0) {
      showLocalStatus('err', 'Upload at least one image or poster.');
      return;
    }

    setPosting(true);
    showLocalStatus('warn', 'Optimizing & uploading poster...', 0);

    try {
      const compressedImages = await Promise.all(images.map(ensureCompressed));
      const primaryImage = compressedImages[0] || '';
      const additional = compressedImages.length > 1 ? JSON.stringify(compressedImages.slice(1)) : '';

      await saveInfographicService(
        {
          title: title.trim(),
          description: (description || '').trim(),
          imageUrl: primaryImage,
          additionalImages: additional,
          category: category || 'General',
          division,
          postedAt: new Date().toISOString(),
        },
        editingItem?.id || null,
      );

      setLocalFeedback(null);
      if (!isEditing) {
        setTitle('');
        setDescription('');
        setCategory('General');
        setDivision('SRS');
        setImages([]);
      }
      if (onSaved) {
        await onSaved(isEditing ? 'Poster updated.' : 'Poster published.');
      }
    } catch (err) {
      console.error('Post error:', err);
      showLocalStatus('err', `Network error: ${err.message || 'Could not save poster.'}`);
    } finally {
      setPosting(false);
    }
  }, [title, images, description, category, division, editingItem, isEditing, onSaved]);

  return (
    <div className="lg:col-span-5 lg:sticky lg:top-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            {isEditing ? 'Edit Poster' : 'Publish Poster'}
          </h2>
        </div>
        {isEditing && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            disabled={posting}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 transition active:scale-95 shrink-0"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
            Title
          </label>
          <input
            required
            placeholder="e.g. IBR Overview 2026"
            className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-slate-50/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            value={title}
            onChange={e => setTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Category
            </label>
            <select
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold bg-slate-50/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              value={category}
              onChange={e => setCategory(e.target.value)}
            >
              <option value="General">General</option>
              {CATEGORIES.filter(c => c.key !== 'All').map(cat => (
                <option key={cat.key} value={cat.key}>{cat.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Division
            </label>
            <select
              required
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold bg-slate-50/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              value={division}
              onChange={e => setDivision(e.target.value)}
            >
              <option value="" disabled>Select division</option>
              {POSTER_DIVISIONS.map(div => (
                <option key={div} value={div}>{div}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
            Description (Optional)
          </label>
          <textarea
            placeholder="Brief summary or key policy highlights..."
            rows={3}
            className="w-full p-3.5 rounded-xl border text-sm bg-slate-50/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>

        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-4 bg-slate-50/50 dark:bg-slate-800/30">
          <input
            type="file"
            id="image-upload"
            accept="image/*,video/*"
            multiple
            onChange={handleImageUpload}
            className="hidden"
          />
          <label
            htmlFor="image-upload"
            className="cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center py-2 group"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <span className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
              Click to upload poster images
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {images.length}/10 slides attached
            </span>
          </label>

          {images.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/60 grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {images.map((img, idx) => (
                <div
                  key={idx}
                  className={`relative rounded-xl overflow-hidden border bg-slate-100 dark:bg-slate-800 ${
                    idx === 0 ? 'border-emerald-500 ring-1 ring-emerald-500/30' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <img
                    src={img}
                    className="w-full h-20 object-cover"
                    alt={`Slide ${idx + 1}`}
                  />
                  {idx === 0 ? (
                    <span className="absolute top-1 left-1 bg-emerald-600 text-white text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md">
                      Cover
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAsCover(idx)}
                      title="Set as cover slide"
                      className="absolute top-1 left-1 bg-slate-900/75 hover:bg-emerald-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md transition"
                    >
                      Set Cover
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => removeImage(idx)}
                    aria-label={`Remove slide ${idx + 1}`}
                    className="absolute top-1 right-1 bg-slate-900/80 hover:bg-rose-600 text-white rounded-md w-5 h-5 flex items-center justify-center transition"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>

                  {images.length > 1 && (
                    <div className="flex items-center justify-between bg-slate-900/75 text-white px-1 py-0.5 text-[10px]">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        aria-label="Move slide left"
                        className="p-0.5 hover:text-emerald-300 disabled:opacity-30"
                      >
                        ←
                      </button>
                      <span className="tabular-nums font-bold">{idx + 1}</span>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        aria-label="Move slide right"
                        className="p-0.5 hover:text-emerald-300 disabled:opacity-30"
                      >
                        →
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl flex items-center gap-2 border ${
              feedback.tone === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : feedback.tone === 'warn'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            <span>{feedback.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={posting}
          className="w-full min-h-[44px] py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-bold text-sm rounded-xl active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-55"
        >
          {posting ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>Saving...</span>
            </>
          ) : (
            <span>{isEditing ? 'Save Poster Changes' : 'Publish Poster'}</span>
          )}
        </button>
      </form>
    </div>
  );
}
