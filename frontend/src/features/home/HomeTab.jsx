import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { SlidingPill } from '../../components/ui';
import { FullLeaderboardModal, ImageViewerModal, EditPreferredNameModal } from '../../components/modals';
import { currentMonth, CATEGORIES, POSTER_DIVISIONS } from '../../utils/constants';
import { summarizePosters, filterPosters } from '../../domain/glossaryModel';
import { getInfographicsDirect, getLeaderboardDirect, updatePreferredNameDirect } from '../../utils/supabaseClient';
import { getScrollBehavior } from '../../utils/motionConfig';
import {
  HomeHeroBanner,
  HomeAdminTrafficCard,
  HomeLeaderboardPodium,
  PosterFeedCard,
  PosterCardSkeleton,
} from './components';

export function HomeTab({
  user,
  streak,
  setActiveTab,
  isDark,
  bookmarkActions,
  onUpdateUser,
  visitorStats,
  triggerInstallPrompt
}) {
  const { isBookmarked = () => false, toggleBookmark = () => {} } = bookmarkActions || {};
  const [posts, setPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [postCat, setPostCat] = useState('All');
  const [postDivision, setPostDivision] = useState('All');
  const [leaderboard, setLeaderboard] = useState([]);
  const [loadingLb, setLoadingLb] = useState(true);
  const [showFullLb, setShowFullLb] = useState(false);
  const [imgViewerPost, setImgViewerPost] = useState(null); // { images, idx }
  const [showEditNameModal, setShowEditNameModal] = useState(false);

  const preferredName = (user?.preferredName || '').trim();
  const realFullName = (user?.fullName || user?.username || user?.email || 'User').trim();
  const greetingName = preferredName || realFullName.split(' ')[0] || 'User';
  const USERNAME = preferredName || realFullName;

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

  const { byCategory: postCatCounts, byDivision: postDivCounts } = useMemo(
    () => summarizePosters(posts),
    [posts],
  );

  const filteredPosts = useMemo(
    () => filterPosters(posts, { category: postCat, division: postDivision }),
    [posts, postCat, postDivision],
  );

  const fetchLeaderboard = useCallback(() => {
    getLeaderboardDirect(currentMonth)
      .then(data => {
        setLeaderboard(Array.isArray(data) ? data : []);
        setLoadingLb(false);
      })
      .catch(err => {
        console.warn("Direct Supabase leaderboard fetch error:", err);
        setLeaderboard([]);
        setLoadingLb(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    getInfographicsDirect()
      .then(data => {
        if (!cancelled && Array.isArray(data)) {
          setPosts(data);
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
      if (Array.isArray(data)) setPosts(data);
      fetchLeaderboard();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }, [fetchLeaderboard]);

  const handleSavePreferredName = async (newName) => {
    const usernameTarget = user || user?.email || user?.fullName || realFullName;
    await updatePreferredNameDirect(usernameTarget, newName);
    if (onUpdateUser) onUpdateUser({ preferredName: newName });
    fetchLeaderboard();
  };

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

          {/* ── MOBILE-ONLY: Leaderboard & Admin Traffic (Retaining 100% Mobile Order) ── */}
          <div className="lg:hidden space-y-5">
            <HomeAdminTrafficCard
              isAdmin={user?.role === 'Admin'}
              visitorStats={visitorStats}
              onOpenAdmin={() => setActiveTab && setActiveTab('admin')}
            />
            <HomeLeaderboardPodium
              leaderboard={leaderboard}
              loadingLb={loadingLb}
              user={user}
              streak={streak}
              onViewAll={() => setShowFullLb(true)}
              onTakeQuiz={() => setActiveTab('quiz')}
            />
          </div>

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
                {CATEGORIES.map(c => {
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

            {/* Division Attribution Filter Strip */}
            <div className="flex items-center gap-1.5 flex-wrap px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-1">
                Division
              </span>
              {['All', ...POSTER_DIVISIONS].map(div => {
                const isSelected = postDivision === div;
                const count = div === 'All' ? posts.length : (postDivCounts[div] || 0);
                return (
                  <button
                    key={div}
                    type="button"
                    onClick={() => setPostDivision(div)}
                    className={`relative min-h-[34px] flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-colors duration-150 active:scale-95 border ${
                      isSelected
                        ? 'text-white border-transparent'
                        : 'bg-white dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70 hover:bg-slate-50 dark:hover:bg-slate-700/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isSelected && (
                      <SlidingPill
                        layoutId="home-division-pill"
                        className="rounded-xl bg-emerald-600 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{div === 'All' ? 'All Divisions' : div}</span>
                    <span
                      className={`relative z-10 text-[10.5px] px-1.5 py-0.5 rounded-md tabular-nums font-extrabold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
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
                    {postCat !== 'All' || postDivision !== 'All'
                      ? 'No posters match the selected category or division filter.'
                      : 'No posters published yet.'}
                  </p>
                  {(postCat !== 'All' || postDivision !== 'All') && (
                    <button
                      type="button"
                      onClick={() => {
                        setPostCat('All');
                        setPostDivision('All');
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
                />
              ))}
            </div>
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
      <FullLeaderboardModal
        isOpen={showFullLb}
        onClose={() => setShowFullLb(false)}
        leaderboard={leaderboard}
        user={user}
        streak={streak}
        isDark={isDark}
        onEditNameClick={() => setShowEditNameModal(true)}
      />

      {/* Fullscreen Image Viewer Modal */}
      <ImageViewerModal
        isOpen={Boolean(imgViewerPost)}
        onClose={() => setImgViewerPost(null)}
        images={imgViewerPost?.images || []}
        currentIndex={imgViewerPost?.idx || 0}
        onChangeIndex={(newIdx) => setImgViewerPost(prev => prev ? ({ ...prev, idx: newIdx }) : null)}
      />

      {/* Edit Preferred Name Modal */}
      <EditPreferredNameModal
        isOpen={showEditNameModal}
        onClose={() => setShowEditNameModal(false)}
        currentName={user?.preferredName || ''}
        fullName={user?.fullName || USERNAME}
        onSave={handleSavePreferredName}
      />
    </div>
  );
}
