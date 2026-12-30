import { describe, it, expect } from 'vitest';
import { AVATAR_PRESETS, getDeterministicAvatar } from '../utils/avatarPresets';
import {
  getMalaysiaDateParts,
  shouldShowMonthlyWinnersPopup,
  markMonthlyWinnersSeen,
} from '../utils/monthlyWinners';
import { buildPdfWatermarkHtml } from '../utils/pdfExport';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('avatarPresets', () => {
  it('provides 8 unique CSP-safe SVG data URI presets', () => {
    expect(AVATAR_PRESETS).toHaveLength(8);
    const ids = new Set(AVATAR_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(8);

    for (const preset of AVATAR_PRESETS) {
      expect(preset.dataUri.startsWith('data:image/svg+xml;utf8,')).toBe(true);
      const decoded = decodeURIComponent(preset.dataUri.replace('data:image/svg+xml;utf8,', ''));
      expect(decoded).toContain('<svg');
      expect(decoded).toContain('</svg>');
    }
  });

  it('returns deterministic avatars for the same seed regardless of casing/whitespace', () => {
    const a = getDeterministicAvatar('90004128');
    const b = getDeterministicAvatar('  90004128  ');
    const c = getDeterministicAvatar('STAFF-ABC');
    const d = getDeterministicAvatar('staff-abc');
    expect(a).toBe(b);
    expect(c).toBe(d);
    expect(AVATAR_PRESETS.some((p) => p.dataUri === a)).toBe(true);
    expect(AVATAR_PRESETS.some((p) => p.dataUri === getDeterministicAvatar(''))).toBe(true);
  });
});

describe('monthlyWinners', () => {
  it('computes Malaysia UTC+8 date parts and rolls Jan 1 back to prior December', () => {
    // 2026-12-31 16:30 UTC === 2027-01-01 00:30 MYT (UTC+8)
    const newYearMyt = getMalaysiaDateParts(new Date('2026-12-31T16:30:00Z'));
    expect(newYearMyt).toEqual({
      year: 2027,
      month: 1,
      day: 1,
      currentMonthKey: '2027-01',
      previousMonthKey: '2026-12',
    });

    const midMonth = getMalaysiaDateParts(new Date('2026-11-15T04:00:00Z'));
    expect(midMonth.currentMonthKey).toBe('2026-11');
    expect(midMonth.previousMonthKey).toBe('2026-10');
    expect(midMonth.day).toBe(15);
  });

  it('shows popup on the 1st day until dismissed and suppresses on other days', () => {
    const storage = createMemoryStorage();
    const firstDay = new Date('2026-12-31T17:00:00Z'); // 2027-01-01 01:00 MYT
    const secondDay = new Date('2027-01-01T17:00:00Z'); // 2027-01-02 01:00 MYT

    const initial = shouldShowMonthlyWinnersPopup({ now: firstDay, search: '', storage });
    expect(initial.show).toBe(true);
    expect(initial.isPreview).toBe(false);
    expect(initial.currentMonthKey).toBe('2027-01');

    markMonthlyWinnersSeen(initial.currentMonthKey, storage);
    const afterSeen = shouldShowMonthlyWinnersPopup({ now: firstDay, search: '', storage });
    expect(afterSeen.show).toBe(false);

    const onSecondDay = shouldShowMonthlyWinnersPopup({ now: secondDay, search: '', storage });
    expect(onSecondDay.show).toBe(false);
  });

  it('always shows in preview mode via ?previewWinners=1', () => {
    const storage = createMemoryStorage();
    markMonthlyWinnersSeen('2027-01', storage);
    const secondDay = new Date('2027-01-01T17:00:00Z'); // 2027-01-02 01:00 MYT

    const preview = shouldShowMonthlyWinnersPopup({
      now: secondDay,
      search: '?previewWinners=1',
      storage,
    });
    expect(preview.show).toBe(true);
    expect(preview.isPreview).toBe(true);
  });
});

describe('buildPdfWatermarkHtml', () => {
  it('renders a repeating diagonal SVG watermark overlay with escaped text', () => {
    const html = buildPdfWatermarkHtml('90004128 <Admin> • SE Internal');
    expect(html).toContain('pdf-watermark-layer');
    expect(html).toContain('<svg');
    expect(html).toContain('patternTransform="rotate(-26)"');
    expect(html).toContain('90004128 &lt;Admin&gt; • SE Internal');
    expect(html).not.toContain('<Admin>');
  });

  it('returns empty string when watermark text is blank', () => {
    expect(buildPdfWatermarkHtml('')).toBe('');
    expect(buildPdfWatermarkHtml('   ')).toBe('');
  });
});
