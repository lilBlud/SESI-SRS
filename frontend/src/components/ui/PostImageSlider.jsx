import React, { useState } from 'react';

export function PostImageSlider({ images, title, onImageClick, aspectRatio = 'aspect-[4/5]', category = null }) {
  const [idx, setIdx] = useState(0);
  if (!images || images.length === 0) return null;

  const currentIdx = Math.min(Math.max(0, idx), images.length - 1);

  const handlePrev = (e) => {
    e.stopPropagation();
    setIdx(i => i === 0 ? images.length - 1 : i - 1);
  };

  const handleNext = (e) => {
    e.stopPropagation();
    setIdx(i => i === images.length - 1 ? 0 : i + 1);
  };

  return (
    <div className={`relative ${aspectRatio} w-full concentric-inner border-alpha overflow-hidden bg-slate-950 shadow-inner group select-none`}>
      <img
        src={images[currentIdx]}
        alt={`${title} ${currentIdx + 1}`}
        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500 cursor-pointer"
        loading="lazy"
        decoding="async"
        onClick={() => onImageClick && onImageClick(currentIdx)}
      />

      {/* Subtle vignette gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30 pointer-events-none" />

      {/* Optional Floating Category Badge */}
      {category && (
        <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
          <span className="px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider bg-slate-900/80 text-white backdrop-blur-md border border-white/20 shadow-sm">
            {category}
          </span>
        </div>
      )}

      {images.length > 1 && (
        <>
          {/* Top-Right Page Indicator */}
          <div className="absolute top-2.5 right-2.5 bg-black/70 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg backdrop-blur-md border border-white/20 shadow-sm z-20 flex items-center gap-1.5 pointer-events-none tabular-nums">
            <svg className="w-3.5 h-3.5 opacity-85" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span>{currentIdx + 1} / {images.length}</span>
          </div>

          {/* Left / Previous Chevron Button */}
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 bg-black/55 hover:bg-black/80 text-white rounded-full backdrop-blur-md border border-white/20 flex items-center justify-center transition-[transform,background-color] duration-150 active:scale-90 shadow-md z-20 hover:scale-105"
            aria-label="Previous poster image"
            title="Previous image"
          >
            <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Right / Next Chevron Button */}
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 bg-black/55 hover:bg-black/80 text-white rounded-full backdrop-blur-md border border-white/20 flex items-center justify-center transition-[transform,background-color] duration-150 active:scale-90 shadow-md z-20 hover:scale-105"
            aria-label="Next poster image"
            title="Next image"
          >
            <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {/* Pagination Dots at Bottom (28px touch/click hit targets around compact visual dots) */}
          <div className="absolute bottom-1.5 left-0 right-0 flex justify-center items-center z-20 pointer-events-auto">
            {images.map((_, dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIdx(dotIdx);
                }}
                className="min-w-[28px] min-h-[28px] flex items-center justify-center active:scale-90 transition-transform"
                aria-label={`Go to image ${dotIdx + 1}`}
              >
                <span
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-250 ${
                    dotIdx === currentIdx
                      ? 'w-5 bg-white shadow-sm ring-1 ring-black/20'
                      : 'w-1.5 bg-white/55 hover:bg-white/85'
                  }`}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
