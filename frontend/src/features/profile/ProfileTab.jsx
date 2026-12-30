import React, { useState, useEffect } from 'react';
import { currentMonth } from '../../utils/constants';
import { 
  updateProfilePictureDirect, 
  updatePreferredNameDirect,
  getUserRecentAnswersDirect,
  getUserActiveMonthsDirect,
  getUserScoreAndRankDirect,
  extractUserTargets
} from '../../utils/supabaseClient';
import { syncUserProfile } from '../../services/userService';
import { isDemoUser } from '../../utils/rbac';
import { EditPreferredNameModal } from '../../components/modals';
import { SiGamanSupportWidget } from '../../components/ui/SiGamanRobotAvatar';
import {
  ProfileHeroCard,
  ProfileStatsBadges,
  RecentQuestionsCarousel,
  BookmarksSection,
  ProfilePhotoPickerModal
} from './components';

export function ProfileTab({ user, bookmarkActions, onUpdateUser, setActiveTab }) {
  const { bookmarks, toggleBookmark } = bookmarkActions || { bookmarks: [], toggleBookmark: () => { } };
  const [recentQuizzes, setRecentQuizzes] = useState([]);
  const [currentRank, setCurrentRank] = useState(null);
  const [totalScore, setTotalScore] = useState(0);
  const [allTimeScore, setAllTimeScore] = useState(0);
  const [loading, setLoading] = useState(() => Boolean(user));
  const [filterMonth, setFilterMonth] = useState(''); // empty = All time
  const [activeMonths, setActiveMonths] = useState([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [errorToast, setErrorToast] = useState(null);

  const showError = (msg) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast(null), 4000);
  };

  const USERNAME = user?.fullName || user?.preferredName || user?.username || user?.email || "User";
  const syncEmail = user?.email || '';
  const syncStaffId = user?.staffId || '';
  const syncFullName = user?.fullName || '';
  const syncId = user?.id ?? null;

  useEffect(() => {
    if (!onUpdateUser || (!syncEmail && !syncStaffId && !syncFullName)) return;
    if (isDemoUser({ id: syncId, email: syncEmail, fullName: syncFullName, staffId: syncStaffId })) return;

    let cancelled = false;
    syncUserProfile({ id: syncId, email: syncEmail, staffId: syncStaffId, fullName: syncFullName })
      .then(data => {
        if (cancelled || !data || data.deleted) return;
        onUpdateUser({
          ...(data.id != null ? { id: data.id } : {}),
          ...(data.fullName ? { fullName: data.fullName } : {}),
          ...(data.staffId ? { staffId: data.staffId } : {}),
          ...(data.profilePicture !== undefined ? { profilePicture: data.profilePicture || '' } : {}),
          ...(data.preferredName !== undefined ? { preferredName: data.preferredName || '' } : {}),
          ...(data.division ? { division: data.division } : {}),
          ...(data.department !== undefined ? { department: data.department || '' } : {}),
          ...(data.unitSection !== undefined ? { unitSection: data.unitSection || '' } : {}),
          ...(data.role ? { role: data.role } : {})
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [syncId, syncEmail, syncStaffId, syncFullName, onUpdateUser]);

  const handleSavePhoto = async (croppedBase64) => {
    setUploadingPhoto(true);
    try {
      const usernameTarget = user?.email || user?.fullName || USERNAME;
      await updateProfilePictureDirect(usernameTarget, croppedBase64);
      if (onUpdateUser) onUpdateUser({ profilePicture: croppedBase64 });
      setShowPhotoModal(false);
    } catch (err) {
      console.error("Profile picture upload error:", err);
      showError("Unable to save photo: " + (err.message || "Network error. Please try again."));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true);
    try {
      const usernameTarget = user?.email || user?.fullName || USERNAME;
      await updateProfilePictureDirect(usernameTarget, '');
      if (onUpdateUser) onUpdateUser({ profilePicture: '' });
      setShowPhotoModal(false);
    } catch (err) {
      showError("Error removing photo: " + err.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSavePreferredName = async (newName) => {
    const usernameTarget = user || user?.email || user?.fullName || USERNAME;
    await updatePreferredNameDirect(usernameTarget, newName);
    if (onUpdateUser) onUpdateUser({ preferredName: newName });
    const userIdentifiers = extractUserTargets(user || usernameTarget);
    getUserScoreAndRankDirect(userIdentifiers, currentMonth)
      .then(stats => {
        if (stats) {
          setCurrentRank(stats.rank);
          setTotalScore(stats.score);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    // Fetch available months for this user once
    const userIdentifiers = extractUserTargets(user || USERNAME);
    if (userIdentifiers.length === 0) return;
    getUserActiveMonthsDirect(userIdentifiers)
      .then(months => {
        const list = [...(months || [])];
        if (!list.includes(currentMonth)) {
          list.unshift(currentMonth);
        }
        setActiveMonths(list);
      })
      .catch(console.error);
  }, [USERNAME, user]);

  useEffect(() => {
    const userIdentifiers = extractUserTargets(user || USERNAME);
    if (userIdentifiers.length === 0) {
      return;
    }

    let cancelled = false;
    Promise.all([
      getUserRecentAnswersDirect(userIdentifiers, filterMonth).catch(() => []),
      getUserScoreAndRankDirect(userIdentifiers, currentMonth).catch(() => ({ score: 0, rank: null })),
      filterMonth ? getUserRecentAnswersDirect(userIdentifiers, '').catch(() => []) : Promise.resolve(null),
    ])
      .then(([directAnswers, directStats, allAnswers]) => {
        if (cancelled) return;
        const answersList = directAnswers || [];
        setRecentQuizzes(answersList);
        const sourceForAllTime = Array.isArray(allAnswers) ? allAnswers : answersList;
        const sumAllTime = sourceForAllTime.reduce((sum, a) => sum + Number(a.pointsAwarded ?? a.PointsAwarded ?? 0), 0);
        setAllTimeScore(sumAllTime);
        if (directStats) {
          setCurrentRank(directStats.rank);
          setTotalScore(directStats.score);
        }
        setLoading(false);
      })
      .catch(err => {
        console.warn("[ProfileTab] Direct profile data fetch failed:", err);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filterMonth, USERNAME, user]);

  const hasUserIdentifiers = extractUserTargets(user || USERNAME).length > 0;
  const effectiveLoading = loading && hasUserIdentifiers;

  return (
    <div className="space-y-5 sm:space-y-6 animate-slideUp">
      {errorToast && (
        <div className="toast toast-top toast-center z-[100]" role="alert">
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="alert alert-error shadow-xl rounded-2xl text-xs sm:text-sm font-bold cursor-pointer"
          >
            <span>{errorToast}</span>
          </button>
        </div>
      )}

      {/* Profile Identity Header Card */}
      <ProfileHeroCard
        user={user}
        username={USERNAME}
        uploadingPhoto={uploadingPhoto}
        onOpenPhotoModal={() => setShowPhotoModal(true)}
        onOpenEditNameModal={() => setShowEditModal(true)}
      />

      {/* Metric Strip */}
      <ProfileStatsBadges
        loading={effectiveLoading}
        totalScore={totalScore}
        allTimeScore={allTimeScore}
        currentRank={currentRank}
        answeredCount={recentQuizzes.length}
      />

      {/* Recent Questions Carousel */}
      <RecentQuestionsCarousel
        loading={effectiveLoading}
        recentQuizzes={recentQuizzes}
        filterMonth={filterMonth}
        setFilterMonth={setFilterMonth}
        activeMonths={activeMonths}
      />

      {/* Bookmarks Section */}
      <BookmarksSection
        bookmarks={bookmarks}
        toggleBookmark={toggleBookmark}
        setActiveTab={setActiveTab}
        user={user}
      />

      {/* Edit Preferred Name Modal */}
      <EditPreferredNameModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        currentName={user?.preferredName || ''}
        fullName={user?.fullName || USERNAME}
        onSave={handleSavePreferredName}
      />

      {/* Photo Picker Action Sheet & Instagram Cropper */}
      <ProfilePhotoPickerModal
        isOpen={showPhotoModal}
        onClose={() => setShowPhotoModal(false)}
        user={user}
        username={USERNAME}
        uploadingPhoto={uploadingPhoto}
        onSavePhoto={handleSavePhoto}
        onRemovePhoto={handleRemovePhoto}
      />

      {/* Support Footer */}
      <footer className="pt-2 pb-20 lg:pb-12 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
        SESI INSIGHT • Strategy &amp; Sustainability (SRS) • Sabah Electricity Sdn. Bhd.
      </footer>

      {/* Floating Si Gaman Inquiry & Support Widget (Profile Only) */}
      <SiGamanSupportWidget />
    </div>
  );
}
