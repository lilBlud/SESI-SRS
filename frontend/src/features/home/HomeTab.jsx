import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense, lazy } from 'react';
import { currentMonth, CATEGORIES } from '../../utils/constants';
import { summarizePosters, filterPosters, getPosterYear } from '../../domain/glossaryModel';
import { getInfographicsDirect, getLeaderboardDirect } from '../../utils/supabaseClient';
import { getScrollBehavior } from '../../utils/motionConfig';
import { formatStaffWatermark } from '../../utils/imageUtils';
import {
  HomeHeroBanner,
  HomeAdminTrafficCard,
  HomeLeaderboardPodium,
  PosterFeedCard,
  PosterCardSkeleton,
} from './components';

const FullLeaderboardModal = lazy(() =>
  import('../../components/modals/FullLeaderboardModal').then(m => ({ default: m.FullLeaderboardModal }))
);
const ImageViewerModal = lazy(() =>
  import('../../components/modals/ImageViewerModal').then(m => ({ default: m.ImageViewerModal }))
);

const INFOGRAPHICS_CACHE_KEY = 'sesi_infographics_cache';
const LEADERBOARD_CACHE_KEY = `sesi_leaderboard_cache_${currentMonth}`;

function readJsonCache(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonCache(key, data, maxChars = 200000) {
  try {
    const serialized = JSON.stringify(data);
    if (serialized.length < maxChars) {
      localStorage.setItem(key, serialized);
    }
  } catch {
    // Ignore quota / private mode errors
  }
}

export function HomeTab({
  user,
  streak,
  setActiveTab,
  isDark,
  bookmarkActions,
  visitorStats,
  triggerInstallPrompt
}) {
  const { isBookmarked = () => false, toggleBookmark = () => {} } = bookmarkActions || {};
  const [posts, setPosts] = useState(() => readJsonCache(INFOGRAPHICS_CACHE_KEY, []));
  const [loadingPosts, setLoadingPosts] = useState(() => readJsonCache(INFOGRAPHICS_CACHE_KEY, []).length === 0);
  const [postCat, setPostCat] = useState('All');
  const [postQuery, setPostQuery] = useState('');
  const [postYear, setPostYear] = useState('All');
  const [postSort, setPostSort] = useState('newest');
  const [leaderboard, setLeaderboard] = useState(() => readJsonCache(LEADERBOARD_CACHE_KEY, []));
  const [loadingLb, setLoadingLb] = useState(() => readJsonCache(LEADERBOARD_CACHE_KEY, []).length === 0);
  const [showFullLb, setShowFullLb] = useState(false);
  const [imgViewerPost, setImgViewerPost] = useState(null); // { images, idx }

  const preferredName = (user?.preferredName || '').trim();
  const realFullName = (user?.fullName || user?.username || user?.email || 'User').trim();
  const greetingName = preferredName || realFullName.split(' ')[0] || 'User';
  const watermarkText = formatStaffWatermark(user);

  const catScrollRef = useRef(null);

  const scrollCatLeft = () => {
    if (catScrollRef.current) {
      catScrollRef.current.scrollBy({ left: -260, behavior: getScrollBehavior() });
    }
  };

  const scrollCatRight = () => {
    if (catScrollRef.current) {
      catScrollRef.current.scrollBy({ left: 260, behavior: getScrollBehavior() });
    }
  };

  const { byCategory: postCatCounts } = useMemo(
    () => summarizePosters(posts),
    [posts],
  );

  const postYears = useMemo(() => {
    const years = new Set();
    for (const p of posts) {
      const y = getPosterYear(p);
      if (y) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [posts]);

  const visibleCategories = useMemo(
    () => CATEGORIES.filter(c => c.key === 'All' || c.key === postCat || (postCatCounts[c.key] || 0) > 0),
    [postCat, postCatCounts],
  );

  const filteredPosts = useMemo(
    () => filterPosters(posts, { category: postCat, query: postQuery, year: postYear, sort: postSort }),
    [posts, postCat, postQuery, postYear, postSort],
  );

  const hasActivePostFilter = postCat !== 'All' || postQuery.trim() !== '' || postYear !== 'All';

  const fetchLeaderboard = useCallback(() => {
    getLeaderboardDirect(currentMonth)
      .then(data => {
        const rows = Array.isArray(data) ? data : [];
        setLeaderboard(rows);
        writeJsonCache(LEADERBOARD_CACHE_KEY, rows);
        setLoadingLb(false);
      })
      .catch(err => {
        console.warn("Direct Supabase leaderboard fetch error:", err);
        setLeaderboard(prev => (prev.length > 0 ? prev : []));
        setLoadingLb(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    getInfographicsDirect()
      .then(data => {
        if (!cancelled && Array.isArray(data)) {
          setPosts(data);
          writeJsonCache(INFOGRAPHICS_CACHE_KEY, data);
        }
      })
      .catch(err => {
        console.warn("Direct Supabase infographics fetch error:", err);
      })
      .finally(() => {
        if (!cancelled) setLoadingPosts(false);
      });

    fetchLeaderboard();
    return () => {
      cancelled = true;
    };
  }, [fetchLeaderboard]);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await getInfographicsDirect({ force: true }).catch(() => null);
      if (Array.isArray(data)) {
        setPosts(data);
        writeJsonCache(INFOGRAPHICS_CACHE_KEY, data);
      }
      fetchLeaderboard();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }, [fetchLeaderboard]);

  return (
    <div className="animate-slideUp">
      {/* ─── TOP SECTION: Welcome Banner & Admin Traffic Card (Always Level & Equal Top Alignment) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch mb-6">
        <div className={user?.role === 'Admin' ? "lg:col-span-8 2xl:col-span-7 flex flex-col" : "lg:col-span-12"}>
          <HomeHeroBanner
            greetingName={greetingName}
            isDark={isDark}
            onNavigateGlossary={() => setActiveTab('glossary')}
            onNavigateQuiz={() => setActiveTab('quiz')}
          />
        </div>
        {user?.role === 'Admin' && (
          <div className="hidden lg:flex lg:col-span-4 2xl:col-span-5 flex-col">
            <HomeAdminTrafficCard
              isAdmin={true}
              visitorStats={visitorStats}
              onOpenAdmin={() => setActiveTab && setActiveTab('admin')}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ─── LEFT COLUMN: Feed, Categories, Posts (8 cols on desktop, 7 on 2xl) ─── */}
        <div className="lg:col-span-8 2xl:col-span-7 space-y-6">
          {/* ── Install App Banner (MOBILE ONLY: hidden on desktop >= 1024px) ── */}
          {typeof window !== 'undefined' && !window.matchMedia('(display-mode: standalone)').matches && !window.navigator.standalone && triggerInstallPrompt && (
            <div
              onClick={triggerInstallPrompt}
              className="lg:hidden cursor-pointer bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-blue-500/15 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-blue-950/50 border border-emerald-500/30 dark:border-emerald-500/40 rounded-2xl p-3.5 flex items-center justify-between shadow-xs hover:bg-emerald-500/20 transition-[transform,background-color] group active:scale-[0.99]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl overflow-hidden bg-white dark:bg-white/95 border border-slate-200/90 dark:border-slate-700/80 shrink-0 shadow-xs flex items-center justify-center p-1">
                  <img src="/assets/logo.png" alt="SESI App Logo" className="w-full h-full object-contain" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug flex items-center gap-1.5">
                    Install SESI App on Phone
                    <span className="text-[9px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 rounded-md">App</span>
                  </div>
                  <div className="text-[11.5px] font-normal text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    Add to your Home Screen for faster access
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold tracking-tight rounded-xl shadow-sm transition-transform active:scale-95 shrink-0 ml-2"
              >
                Install
              </button>
            </div>
          )}

          {/* ── MOBILE-ONLY: Admin Traffic Card above feed ── */}
          {user?.role === 'Admin' && (
            <div className="lg:hidden">
              <HomeAdminTrafficCard
                isAdmin={true}
                visitorStats={visitorStats}
                onOpenAdmin={() => setActiveTab && setActiveTab('admin')}
              />
            </div>
          )}

          {/* ── Posts Section (Responsive 2-Column Grid on Desktop) ── */}
          <div id="posts" className="scroll-mt-28 space-y-4">
            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="text-base sm:text-lg lg:text-xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <svg className="w-5 h-5 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
                  </svg>
                  Latest Regulatory Updates &amp; Posts
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="tooltip tooltip-bottom" data-tip="Refresh feed & leaderboard">
                  <button
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                    className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-90 transition-[transform,background-color,opacity] duration-150 disabled:opacity-50 border-alpha"
                    aria-label="Refresh feed and leaderboard"
                  >
                    <svg className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : 'transition-transform duration-300 hover:rotate-180'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.1" vectorEffect="non-scaling-stroke" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </button>
                </div>
                <span className="text-xs lg:text-[13px] font-bold text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-800/80 px-2.5 py-1.5 rounded-lg tabular-nums">
                  {loadingPosts && posts.length === 0 ? 'Loading...' : `${filteredPosts.length} posts`}
                </span>
              </div>
            </div>

            {/* Post Search, Year & Sort Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.1" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={postQuery}
                  onChange={(e) => setPostQuery(e.target.value)}
                  placeholder="Filter posts by title, keyword, or topic..."
                  aria-label="Filter posts"
                  className="w-full h-10 pl-10 pr-8 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                />
                {postQuery && (
                  <button
                    type="button"
                    onClick={() => setPostQuery('')}
                    aria-label="Clear post search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold px-1"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {postYears.length > 0 && (
                  <select
                    value={postYear}
                    onChange={(e) => setPostYear(e.target.value)}
                    aria-label="Filter posts by year"
                    className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    <option value="All">All Years</option>
                    {postYears.map(yr => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                )}
                <select
                  value={postSort}
                  onChange={(e) => setPostSort(e.target.value)}
                  aria-label="Sort posts"
                  className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="newest">Latest First</option>
                  <option value="oldest">Oldest First</option>
                </select>
              </div>
            </div>

            {/* Sleek Horizontal Category Chips Filter with Navigation Controls */}
            <div className="flex items-center gap-1.5 w-full">
              {/* Left Scroll Arrow (Desktop / Tablet only) */}
              <button
                type="button"
                onClick={scrollCatLeft}
                className="hidden sm:flex w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white items-center justify-center transition-[transform,background-color,color] duration-150 active:scale-90 shadow-xs shrink-0"
                title="Scroll categories left"
                aria-label="Scroll categories left"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              {/* Scrollable Container with horizontal-only onWheel + #6 Masked Edges */}
              <div
                ref={catScrollRef}
                onWheel={(e) => {
                  if (e.shiftKey && e.deltaY) {
                    e.currentTarget.scrollLeft += e.deltaY;
                  } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                    e.currentTarget.scrollLeft += e.deltaX;
                  }
                }}
                className="flex-1 flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 px-2 scrollbar-none no-scrollbar scroll-smooth mask-fade-x"
              >
                {visibleCategories.map(c => {
                  const isSelected = postCat === c.key;
                  const count = c.key === 'All' ? posts.length : (postCatCounts[c.key] || 0);
                  return (
                    <button
                      key={c.key}
                      onClick={(e) => {
                        setPostCat(c.key);
                        e.currentTarget.scrollIntoView({ behavior: getScrollBehavior(), block: 'nearest', inline: 'center' });
                      }}
                      className={`min-h-[38px] flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-bold whitespace-nowrap transition-[transform,background-color,border-color,color] duration-150 active:scale-95 shrink-0 border ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-sm'
                          : 'bg-white dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70 hover:bg-slate-50 dark:hover:bg-slate-700/60 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{c.label}</span>
                      <span
                        className={`text-[10.5px] px-1.5 py-0.5 rounded-md tabular-nums font-extrabold ${
                          isSelected
                            ? 'bg-white/20 dark:bg-slate-900/15 text-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Scroll Arrow (Desktop / Tablet only) */}
              <button
                type="button"
                onClick={scrollCatRight}
                className="hidden sm:flex w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white items-center justify-center transition-[transform,background-color,color] duration-150 active:scale-90 shadow-xs shrink-0"
                title="Scroll categories right"
                aria-label="Scroll categories right"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            {/* Posts Grid: 1 column on mobile, 2 columns on widescreen */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
              {loadingPosts && posts.length === 0 ? (
                [0, 1].map(skeletonIdx => (
                  <PosterCardSkeleton key={`post-skeleton-${skeletonIdx}`} />
                ))
              ) : filteredPosts.length === 0 ? (
                <div className="xl:col-span-2 bg-white/90 dark:bg-slate-900/90 border-alpha concentric-card p-8 text-center space-y-3 shadow-xs">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {hasActivePostFilter
                      ? 'No posters match the selected filter.'
                      : 'No posters published yet.'}
                  </p>
                  {hasActivePostFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setPostCat('All');
                        setPostQuery('');
                        setPostYear('All');
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition active:scale-95 shadow-xs"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              ) : filteredPosts.map(post => (
                <PosterFeedCard
                  key={post.id}
                  post={post}
                  bookmarked={isBookmarked(post.id, 'poster')}
                  onToggleBookmark={toggleBookmark}
                  onImageClick={(images, idx) => setImgViewerPost({ images, idx })}
                  watermarkText={watermarkText}
                />
              ))}
            </div>
          </div>

          {/* ── MOBILE-ONLY: Leaderboard below Latest Posts ── */}
          <div className="lg:hidden pt-2">
            <HomeLeaderboardPodium
              leaderboard={leaderboard}
              loadingLb={loadingLb}
              user={user}
              streak={streak}
              onViewAll={() => setShowFullLb(true)}
              onTakeQuiz={() => setActiveTab('quiz')}
            />
          </div>
        </div>

        {/* ─── RIGHT COLUMN: Sticky Leaderboard & Quick Widgets (4 cols on desktop, 5 on 2xl) ─── */}
        <div className="hidden lg:block lg:col-span-4 2xl:col-span-5 lg:sticky lg:top-6 space-y-6">
          {/* Leaderboard Podium with Integrated Daily Challenge & Streak Strip */}
          <HomeLeaderboardPodium
            leaderboard={leaderboard}
            loadingLb={loadingLb}
            user={user}
            streak={streak}
            onViewAll={() => setShowFullLb(true)}
            onTakeQuiz={() => setActiveTab('quiz')}
          />
        </div>
      </div>

      {/* Full Leaderboard Modal */}
      {showFullLb && (
        <Suspense fallback={null}>
          <FullLeaderboardModal
            isOpen={showFullLb}
            onClose={() => setShowFullLb(false)}
            leaderboard={leaderboard}
            user={user}
            streak={streak}
            isDark={isDark}
            onTakeQuiz={() => {
              setShowFullLb(false);
              setActiveTab('quiz');
            }}
          />
        </Suspense>
      )}

      {/* Fullscreen Image Viewer Modal */}
      {Boolean(imgViewerPost) && (
        <Suspense fallback={null}>
          <ImageViewerModal
            isOpen={Boolean(imgViewerPost)}
            onClose={() => setImgViewerPost(null)}
            images={imgViewerPost?.images || []}
            currentIndex={imgViewerPost?.idx || 0}
            onChangeIndex={(newIdx) => setImgViewerPost(prev => prev ? ({ ...prev, idx: newIdx }) : null)}
            watermarkText={watermarkText}
          />
        </Suspense>
      )}
    </div>
  );
}
