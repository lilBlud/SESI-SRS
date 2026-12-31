import React, { useState, useRef, useCallback } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { getColor } from '../../../utils/constants';
import { isMathFormula } from '../../../domain/glossaryModel';
import { EASE_OUT_EXPO } from '../../../utils/motionConfig';

const SWIPE_OFFSET_THRESHOLD = 65;
const SWIPE_VELOCITY_THRESHOLD = 400;

const CARD_SLIDE_VARIANTS = {
  enter: (dir) => ({
    x: dir >= 0 ? 48 : -48,
    opacity: 0,
    scale: 0.97,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
  },
  exit: (dir) => ({
    x: dir >= 0 ? -48 : 48,
    opacity: 0,
    scale: 0.97,
  }),
};

export function GlossaryFlashcardView({
  filtered = [],
  flashcardIdx,
  setFlashcardIdx,
  flipped,
  setFlipped,
  onFlip,
  isBookmarked,
  toggleBookmark
}) {
  const [direction, setDirection] = useState(1);
  const didDragRef = useRef(false);

  const safeIdx = Math.min(flashcardIdx, Math.max(0, filtered.length - 1));

  const goNext = useCallback(() => {
    if (safeIdx >= filtered.length - 1) return;
    setDirection(1);
    setFlashcardIdx(i => Math.min(filtered.length - 1, i + 1));
    setFlipped(false);
  }, [safeIdx, filtered.length, setFlashcardIdx, setFlipped]);

  const goPrev = useCallback(() => {
    if (safeIdx <= 0) return;
    setDirection(-1);
    setFlashcardIdx(i => Math.max(0, i - 1));
    setFlipped(false);
  }, [safeIdx, setFlashcardIdx, setFlipped]);

  // Keyboard navigation for desktop: Space to flip, Arrows to navigate
  React.useEffect(() => {
    if (filtered.length === 0) return undefined;
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        onFlip();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filtered.length, onFlip, goNext, goPrev]);

  if (filtered.length === 0) return null;

  const card = filtered[safeIdx];
  const clr = getColor(card.cat);
  const deckProgress = filtered.length > 0 ? Math.round(((safeIdx + 1) / filtered.length) * 100) : 0;

  const handleCardTap = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    onFlip();
  };

  return (
    <div className="flex flex-col items-center w-full py-3">
      {/* Subtle Deck Progress Bar (Staging & Pose-to-Pose orientation) */}
      <div className="w-full max-w-md lg:max-w-2xl xl:max-w-3xl mb-4">
        <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <m.div
            className="w-full h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 origin-left"
            initial={false}
            animate={{ scaleX: deckProgress / 100 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          />
        </div>
      </div>

      <div className="w-full max-w-md lg:max-w-2xl xl:max-w-3xl overflow-visible px-0.5 py-2">
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <m.div
            key={card.id || card.term || safeIdx}
            custom={direction}
            variants={CARD_SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragStart={() => { didDragRef.current = true; }}
            onDragEnd={(_event, info) => {
              const swipedLeft = info.offset.x < -SWIPE_OFFSET_THRESHOLD || info.velocity.x < -SWIPE_VELOCITY_THRESHOLD;
              const swipedRight = info.offset.x > SWIPE_OFFSET_THRESHOLD || info.velocity.x > SWIPE_VELOCITY_THRESHOLD;
              if (swipedLeft && safeIdx < filtered.length - 1) {
                goNext();
              } else if (swipedRight && safeIdx > 0) {
                goPrev();
              }
              setTimeout(() => { didDragRef.current = false; }, 50);
            }}
            className="w-full h-72 lg:h-[380px] xl:h-[420px] cursor-grab active:cursor-grabbing touch-pan-y select-none"
            onClick={handleCardTap}
          >
            {/* Dedicated non-transformed perspective stage for crisp CSS 3D flip */}
            <div className={`flashcard w-full h-full ${flipped ? 'flipped' : ''}`} style={{ perspective: '1200px' }}>
              <div
                className="flashcard-inner relative w-full h-full rounded-3xl"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                  transition: 'transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Front Face (no overflow-hidden on preserve-3d face) */}
                <div
                  className="flashcard-front absolute inset-0 w-full h-full"
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(0deg)',
                  }}
                >
                  <div className={`relative w-full h-full overflow-hidden rounded-3xl flex flex-col items-center justify-center ${clr.bg} p-6 lg:p-10 shadow-lg border border-slate-200 dark:border-slate-700`}>
                    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
                      <div className={`flashcard-aurora-1 absolute -top-12 -left-12 w-48 h-48 rounded-full blur-2xl opacity-35 dark:opacity-25 ${clr.pill}`} />
                    </div>
                    <span className="relative z-10 inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-4 bg-white/70 dark:bg-slate-800/70 backdrop-blur-xs px-3 py-1 rounded-full border border-slate-200/70 dark:border-slate-700/60">
                      <span className="sm:hidden">Tap to flip • Swipe for next</span>
                      <span className="hidden sm:inline-flex items-center gap-1.5">
                        <span>Tap or press</span>
                        <kbd className="kbd kbd-xs font-mono">Space</kbd>
                        <span>to reveal</span>
                      </span>
                    </span>
                    <h2 className={`relative z-10 text-3xl sm:text-4xl lg:text-5xl font-extrabold text-center tracking-tight ${clr.text}`}>{card.term}</h2>
                    {card.full && !card.term.includes(' ') && (
                      <div className="relative z-10 mt-4 text-sm lg:text-base font-bold text-slate-700 dark:text-slate-200 text-center px-4 leading-snug max-w-lg">{card.full}</div>
                    )}
                  </div>
                </div>

                {/* Back Face (no overflow-hidden or relative conflict on preserve-3d face) */}
                <div
                  className="flashcard-back absolute inset-0 w-full h-full"
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                  }}
                >
                  <div className={`relative w-full h-full overflow-hidden rounded-3xl flex flex-col items-center justify-between ${clr.bg} p-5 lg:p-8 text-center border border-slate-200 dark:border-slate-700 shadow-lg`}>
                    {/* Original 3-Orb Aurora Mesh Glow + Looping Sweeping Light Sheen */}
                    <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-3xl" aria-hidden="true">
                      <div className={`flashcard-aurora-1 absolute -top-10 -left-10 w-44 h-44 rounded-full blur-xl opacity-45 dark:opacity-35 ${clr.pill}`} />
                      <div className="flashcard-aurora-2 absolute -bottom-10 -right-10 w-48 h-48 rounded-full blur-xl opacity-40 dark:opacity-30 bg-cyan-400 dark:bg-cyan-500" />
                      <div className="flashcard-aurora-3 absolute top-1/4 left-1/3 w-36 h-36 rounded-full blur-lg opacity-35 dark:opacity-25 bg-fuchsia-400 dark:bg-emerald-500" />
                      <div className="flashcard-aurora-sheen absolute inset-y-0 -left-20 w-36 bg-gradient-to-r from-transparent via-white/35 dark:via-white/20 to-transparent pointer-events-none" />
                    </div>

                    {/* Back Content Container */}
                    <div className="relative z-10 w-full flex-1 flex flex-col items-center justify-center overflow-y-auto px-3 py-1 text-center">
                      <div className="w-full my-auto flex flex-col items-center justify-center text-center space-y-3">
                        <p className="text-[14px] sm:text-[14.5px] lg:text-[16px] text-slate-900 dark:text-slate-50 font-semibold leading-relaxed whitespace-pre-wrap text-center max-w-sm lg:max-w-xl">
                          {card.desc}
                        </p>

                        {isMathFormula(card.formula) && (
                          <div className="w-full flex flex-col items-center justify-center text-center pt-2.5 border-t border-slate-300/40 dark:border-slate-700/40">
                            <div className={`inline-flex items-center gap-1.5 text-[13px] sm:text-[13.5px] lg:text-[15px] font-bold text-center mb-1.5 leading-snug ${clr.text}`}>
                              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.1" d="M4 7h16M4 17h16M7 4v16M17 4v16" />
                              </svg>
                              <span>{card.formula}</span>
                            </div>
                            {card.formulaNotations && (
                              <div className="text-[11.5px] lg:text-xs text-slate-800 dark:text-slate-200 mt-1 leading-normal text-center max-w-md">
                                <span className="font-bold text-slate-900 dark:text-white">Notations:</span> <span>{card.formulaNotations.replace(/\n/g, ', ')}</span>
                              </div>
                            )}
                            {card.formulaTermMeanings && (
                              <div className="text-[11px] sm:text-[11.5px] lg:text-xs text-slate-800 dark:text-slate-200 mt-1 leading-normal text-center max-w-md">
                                <span className="font-bold text-slate-900 dark:text-white">Meanings:</span> <span>{card.formulaTermMeanings.replace(/\n/g, ' | ')}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom Actions */}
                    <div className="relative z-10 pt-2 pb-0.5 w-full flex flex-col items-center gap-1.5 shrink-0">
                      <div className="text-[10.5px] bg-emerald-100/95 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 px-2.5 py-0.5 rounded-full font-bold shadow-2xs border border-emerald-200/50 dark:border-emerald-800/50">
                        ✓ Streak counted!
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleBookmark(card, 'glossary'); }}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-[transform,background-color,border-color,color] active:scale-95 text-[11.5px] font-bold shadow-2xs ${
                          isBookmarked(card.id || card.term, 'glossary')
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-white/90 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300/80 dark:border-slate-700/80'
                        }`}
                      >
                        <svg className="w-3.5 h-3.5" fill={isBookmarked(card.id || card.term, 'glossary') ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                        </svg>
                        {isBookmarked(card.id || card.term, 'glossary') ? 'Saved' : 'Bookmark'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </m.div>
        </AnimatePresence>
      </div>

      {/* Navigation Controls */}
      <div className="w-full max-w-md lg:max-w-2xl xl:max-w-3xl flex justify-between items-center mt-5 gap-2">
        <button
          type="button"
          onClick={goPrev}
          disabled={safeIdx === 0}
          className="min-h-[44px] px-5 py-2.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white rounded-xl text-xs sm:text-[13px] font-bold transition-[transform,background-color,opacity] duration-150 active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100 inline-flex items-center gap-1.5"
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M15 19l-7-7 7-7" />
          </svg>
          <span>Previous</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
            {safeIdx + 1} of {filtered.length}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400">
            <kbd className="kbd kbd-xs">Space</kbd> to flip • <kbd className="kbd kbd-xs">←</kbd> <kbd className="kbd kbd-xs">→</kbd> navigate
          </span>
        </div>
        <button
          type="button"
          onClick={goNext}
          disabled={safeIdx === filtered.length - 1}
          className="min-h-[44px] px-5 py-2.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white rounded-xl text-xs sm:text-[13px] font-bold transition-[transform,background-color,opacity] duration-150 active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100 inline-flex items-center gap-1.5"
        >
          <span>Next</span>
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
