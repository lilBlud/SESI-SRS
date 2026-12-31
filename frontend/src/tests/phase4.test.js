import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  hashString,
  parseDataUri,
  rewriteInfographicRow,
} from '../../functions/api/public/_edgeCache.js';
import {
  shouldRecordVisitNow,
  markVisitRecorded,
  VISIT_COOLDOWN_MS,
} from '../hooks/useVisitorTracking';
import { fetchEdgeJson } from '../services/edgePublicClient';
import { searchGlossaryTerms, splitHighlightSegments } from '../domain/glossaryModel';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('edgeCache helpers', () => {
  it('computes deterministic base36 FNV-1a hashes', () => {
    const h1 = hashString('data:image/webp;base64,AAAA');
    const h2 = hashString('data:image/webp;base64,AAAA');
    const h3 = hashString('data:image/webp;base64,AAAB');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1.length).toBeGreaterThan(0);
  });

  it('decodes valid base64 image data URIs and rejects invalid inputs', () => {
    const sample = btoa('hello-webp');
    const decoded = parseDataUri(`data:image/webp;base64,${sample}`);
    expect(decoded).not.toBeNull();
    expect(decoded.mime).toBe('image/webp');
    expect(Array.from(decoded.bytes)).toEqual(Array.from('hello-webp', c => c.charCodeAt(0)));

    expect(parseDataUri('https://example.com/poster.png')).toBeNull();
    expect(parseDataUri('data:text/plain;base64,AAAA')).toBeNull();
    expect(parseDataUri('')).toBeNull();
  });

  it('rewrites base64 poster images to immutable edge URLs and preserves https URLs', () => {
    const b64One = `data:image/webp;base64,${btoa('img-1')}`;
    const b64Two = `data:image/jpeg;base64,${btoa('img-2')}`;
    const extUrl = 'https://cdn.example.com/keep.png';

    const rewritten = rewriteInfographicRow({
      Id: 23,
      Title: 'Sabah Next Chapter',
      Description: 'Desc',
      Category: 'BDV',
      Division: 'SRS',
      PostedAt: '2026-12-01T00:00:00Z',
      ImageUrl: b64One,
      AdditionalImages: JSON.stringify([extUrl, b64Two]),
    });

    expect(rewritten.ImageUrl).toMatch(/^\/api\/public\/poster-image\?id=23&idx=0&v=[a-z0-9]+$/);
    const addArr = JSON.parse(rewritten.AdditionalImages);
    expect(addArr[0]).toBe(extUrl);
    expect(addArr[1]).toMatch(/^\/api\/public\/poster-image\?id=23&idx=2&v=[a-z0-9]+$/);
    expect(rewritten.Title).toBe('Sabah Next Chapter');
    expect(rewritten.Division).toBe('SRS');
  });
});

describe('visitor tracking cooldown', () => {
  it('records initially, suppresses within 30 minutes, and allows after cooldown', () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;

    expect(shouldRecordVisitNow('staff_42', storage, t0)).toBe(true);
    markVisitRecorded('staff_42', storage, t0);

    // 10 minutes later -> suppressed
    expect(shouldRecordVisitNow('staff_42', storage, t0 + 10 * 60 * 1000)).toBe(false);
    // 31 minutes later -> allowed
    expect(shouldRecordVisitNow('staff_42', storage, t0 + VISIT_COOLDOWN_MS + 60 * 1000)).toBe(true);
  });
});

describe('edgePublicClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns parsed JSON on 200 and gracefully returns null on error or network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('ok')) {
        return {
          ok: true,
          headers: { get: () => 'application/json; charset=utf-8' },
          json: async () => [{ id: 1 }],
        };
      }
      if (String(url).includes('fail')) {
        return { ok: false, status: 503, headers: { get: () => 'application/json' } };
      }
      throw new Error('Network down');
    }));

    expect(await fetchEdgeJson('/api/public/ok')).toEqual([{ id: 1 }]);
    expect(await fetchEdgeJson('/api/public/fail')).toBeNull();
    expect(await fetchEdgeJson('/api/public/throw')).toBeNull();
  });
});

describe('searchGlossaryTerms', () => {
  const sample = [
    { id: 1, term: 'SAIDI', full: 'System Average Interruption Duration Index', desc: 'Average outage duration per customer', cat: 'Corporate Performance', formula: 'Total customer minutes / total customers' },
    { id: 2, term: 'SE Generation', full: '', desc: "SE's wholly owned generation plants under SLAs.", cat: 'IBR Framework', formula: '' },
    { id: 3, term: 'Customer Minutes', full: '', desc: 'Used in reliability tracking for power outages.', cat: 'Corporate Performance', formula: '' },
  ];

  it('matches multi-word queries across description and ranks exact/title matches first', () => {
    const out = searchGlossaryTerms(sample, { query: 'outage duration' });
    expect(out.map(t => t.term)).toEqual(['SAIDI']);

    const ranked = searchGlossaryTerms(sample, { query: 'customer' });
    expect(ranked[0].term).toBe('Customer Minutes');
    expect(ranked.map(t => t.term)).toContain('SAIDI');
  });

  it('matches words inside formulas and respects category filter', () => {
    expect(searchGlossaryTerms(sample, { query: 'minutes' }).map(t => t.term)).toEqual(['Customer Minutes', 'SAIDI']);
    expect(searchGlossaryTerms(sample, { query: 'generation', category: 'IBR Framework' }).map(t => t.term)).toEqual(['SE Generation']);
    expect(searchGlossaryTerms(sample, { query: 'generation', category: 'ESG' })).toEqual([]);
  });
});

describe('splitHighlightSegments', () => {
  it('highlights single and multiple words case-insensitively', () => {
    expect(splitHighlightSegments('Analyzing gases dissolved in oil', 'gases')).toEqual([
      { text: 'Analyzing ', match: false },
      { text: 'gases', match: true },
      { text: ' dissolved in oil', match: false },
    ]);

    expect(splitHighlightSegments('Dissolved Gas Analysis (DGA)', 'gas dga')).toEqual([
      { text: 'Dissolved ', match: false },
      { text: 'Gas', match: true },
      { text: ' Analysis (', match: false },
      { text: 'DGA', match: true },
      { text: ')', match: false },
    ]);
  });

  it('escapes regex-special characters and handles blank queries', () => {
    expect(splitHighlightSegments('Capacity (MW) & C++', '(mw) c++')).toEqual([
      { text: 'Capacity ', match: false },
      { text: '(MW)', match: true },
      { text: ' & ', match: false },
      { text: 'C++', match: true },
    ]);

    expect(splitHighlightSegments('Plain text', '   ')).toEqual([
      { text: 'Plain text', match: false },
    ]);
  });
});
