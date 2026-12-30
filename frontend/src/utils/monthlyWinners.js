/**
 * Helpers for the 1st-of-month Top 1-2-3 Congratulations popup in Malaysia time (UTC+8).
 */

const MALAYSIA_OFFSET_MS = 8 * 3600 * 1000;
const STORAGE_PREFIX = 'sesi_monthly_winners_seen_';

export function getMalaysiaDateParts(now = new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  const myDate = new Date(instant.getTime() + MALAYSIA_OFFSET_MS);
  const year = myDate.getUTCFullYear();
  const month = myDate.getUTCMonth() + 1;
  const day = myDate.getUTCDate();

  const currentMonthKey = `${year}-${String(month).padStart(2, '0')}`;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const previousMonthKey = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;

  return {
    year,
    month,
    day,
    currentMonthKey,
    previousMonthKey,
  };
}

export function getMonthlyWinnersStorageKey(currentMonthKey) {
  return `${STORAGE_PREFIX}${currentMonthKey}`;
}

export function shouldShowMonthlyWinnersPopup({
  now = new Date(),
  search = '',
  storage = null,
} = {}) {
  const parts = getMalaysiaDateParts(now);
  const params = new URLSearchParams(String(search || ''));
  const isPreview = params.get('previewWinners') === '1';

  if (isPreview) {
    return { show: true, isPreview: true, ...parts };
  }

  let seen = false;
  try {
    const key = getMonthlyWinnersStorageKey(parts.currentMonthKey);
    seen = storage?.getItem?.(key) === 'true';
  } catch {
    seen = false;
  }

  return {
    show: parts.day === 1 && !seen,
    isPreview: false,
    ...parts,
  };
}

export function markMonthlyWinnersSeen(
  currentMonthKey,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
) {
  if (!currentMonthKey || !storage?.setItem) return;
  try {
    storage.setItem(getMonthlyWinnersStorageKey(currentMonthKey), 'true');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
