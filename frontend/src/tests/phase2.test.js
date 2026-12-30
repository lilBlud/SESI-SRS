import { describe, it, expect, beforeEach, vi } from 'vitest';
import { filterPosters } from '../domain/glossaryModel';
import { buildChartSvgHtml } from '../utils/pdfExport';

vi.mock('../services/apiConfig', () => ({
  supabase: {
    from: () => ({
      select: async () => ({ data: [], error: null }),
      upsert: async () => ({ error: null }),
    }),
  },
}));

import {
  loadFutureGenProjects,
  saveFutureGenProject,
  resetFutureGenProjects,
} from '../services/futureGenService';

describe('filterPosters year & sort', () => {
  const sample = [
    { id: 1, title: 'Old Post', category: 'IBR Framework', postedAt: '2025-05-01T00:00:00Z' },
    { id: 2, title: 'Latest Post', category: 'BDV', postedAt: '2026-12-23T00:00:00Z' },
    { id: 3, title: 'Mid Post', category: 'IBR Framework', postedAt: '2026-06-15T00:00:00Z' },
  ];

  it('sorts newest first by default', () => {
    const out = filterPosters(sample);
    expect(out.map(p => p.id)).toEqual([2, 3, 1]);
  });

  it('filters by year and supports oldest-first sort', () => {
    const out = filterPosters(sample, { year: '2026', sort: 'oldest' });
    expect(out.map(p => p.id)).toEqual([3, 2]);
  });
});

describe('buildChartSvgHtml', () => {
  it('renders an inline SVG trend chart for the latest year', () => {
    const chartData = JSON.stringify([
      { year: '2025', month: 'Jan', value: 10 },
      { year: '2026', month: 'Jan', value: 12 },
      { year: '2026', month: 'Feb', value: 18 },
      { year: '2026', month: 'Mar', value: 15 },
    ]);
    const html = buildChartSvgHtml(chartData, 'SAIDI', 'in mins');
    expect(html).toContain('<svg');
    expect(html).toContain('SAIDI Trend (2026)');
    expect(html).toContain('Jan');
    expect(html).toContain('Feb');
    expect(html).toContain('Mar');
    expect(html).toContain('18');
  });

  it('returns empty string for empty chart data', () => {
    expect(buildChartSvgHtml('', 'SAIDI')).toBe('');
    expect(buildChartSvgHtml('[]', 'SAIDI')).toBe('');
  });
});

describe('futureGenService save/load/reset', () => {
  beforeEach(() => {
    const store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    });
  });

  it('persists edits to a project breakdown and resets cleanly', async () => {
    const initial = loadFutureGenProjects();
    const target = initial[0];
    expect(target).toBeTruthy();

    await saveFutureGenProject({
      id: target.id,
      name: 'Updated Plant Name',
      capacity: '99 MW',
      cod: 'Q4 2029',
    });

    const reloaded = loadFutureGenProjects().find(p => p.id === target.id);
    expect(reloaded.name).toBe('Updated Plant Name');
    expect(reloaded.capacity).toBe('99 MW');
    expect(reloaded.cod).toBe('Q4 2029');

    const reset = resetFutureGenProjects().find(p => p.id === target.id);
    expect(reset.name).toBe(target.name);
  });
});
