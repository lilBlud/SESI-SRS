import React from 'react';
import { PostImageSlider, StaffWatermarkOverlay, saveImage } from '../../../components/ui';
import { formatStaffWatermark } from '../../../utils/imageUtils';
import { unpackPosterImages } from '../../../domain/glossaryModel';
import { getColor } from '../../../utils/constants';

export function PosterCardSkeleton() {
  return (
    <div
      className="bg-white/90 dark:bg-slate-900/90 border-alpha concentric-card p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,0,0,0.08)] animate-pulse space-y-4"
      aria-hidden="true"
    >
      <div className="space-y-2">
        <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800" />
      </div>
      <div className="h-56 w-full rounded-xl bg-slate-200/80 dark:bg-slate-800" />
      <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-slate-800" />
    </div>
  );
}

export function PosterFeedCard({ post, bookmarked, onToggleBookmark, onImageClick, watermarkText = '' }) {
  const allImages = unpackPosterImages(post);
  const hasImages = allImages.length > 0;
  const dateStr = post.postedAt
    ? new Date(post.postedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : '';
  const clr = getColor(post.category || 'General');

  return (
    <div className="bg-white/90 dark:bg-slate-900/90 surface-depth-1 border-alpha backdrop-blur-2xl concentric-card p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,0,0,0.08)] relative overflow-hidden transition-all flex flex-col justify-between [content-visibility:auto] [contain-intrinsic-size:auto_520px]">
      <div>
        <div className="flex justify-between items-start mb-3 min-h-[64px] sm:min-h-[72px]">
          <div className="pr-12">
            <span className={`text-[10.5px] font-bold uppercase tracking-wider ${clr.text} mb-1 flex items-center gap-1.5`}>
              <span className="text-sm">{clr.emoji}</span> {post.category || 'General'}
            </span>
            <h2 className="text-[17px] sm:text-[18px] font-extrabold text-slate-900 dark:text-white leading-snug tracking-tight line-clamp-2">
              {post.title}
            </h2>
            {(dateStr || post.division) && (
              <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                {dateStr}
                {dateStr && post.division ? ' · ' : ''}
                {post.division && (
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Posted by {post.division}
                  </span>
                )}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(post, 'poster')}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-150 active:scale-90 absolute top-5 right-5 ${
              bookmarked
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
            }`}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark this poster'}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this poster'}
          >
            <svg className="w-4 h-4" fill={bookmarked ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
            </svg>
          </button>
        </div>

        {hasImages && (
          <div className="space-y-2 mb-3 relative overflow-hidden rounded-xl">
            <PostImageSlider
              images={allImages}
              title={post.title}
              onImageClick={(idx) => onImageClick(allImages, idx)}
            />
            <StaffWatermarkOverlay text={watermarkText || formatStaffWatermark()} />
          </div>
        )}

        {post.description && (
          <p className="mt-2 text-[13px] sm:text-[13.5px] text-slate-700 dark:text-slate-300 font-normal leading-relaxed mb-3">
            {post.description}
          </p>
        )}
      </div>

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {hasImages && (
            <button
              type="button"
              onClick={() => saveImage(allImages[0], `${post.title.replace(/\s+/g, '_')}.png`, { watermarkText: watermarkText || formatStaffWatermark() })}
              className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[12px] font-semibold rounded-xl transition-all duration-150 active:scale-95"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Save Image
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] font-semibold tracking-normal">
          <svg className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.1" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>SESI Regulatory Insight</span>
        </div>
      </div>
    </div>
  );
}
