/**
 * Read-only synthetic load test for https://sesi--srs.pages.dev
 * Simulates progressive stages of 500 -> 1,000 -> 2,000 concurrent virtual users.
 * Zero database writes are performed.
 */

const BASE_URL = (process.env.LOAD_TEST_URL || 'https://sesi--srs.pages.dev').replace(/\/$/, '');
const STAGES = [
  { label: '500 simultaneous burst', total: 500, concurrency: 500 },
  { label: '1,000 simultaneous burst', total: 1000, concurrency: 1000 },
  { label: '2,000-user Assembly wave (150-worker pool)', total: 2000, concurrency: 150 },
];
const TIMEOUT_MS = 15000;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function timedGet(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = performance.now();
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    const buf = await res.arrayBuffer();
    const elapsedMs = performance.now() - start;
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      bytes: buf.byteLength,
      elapsedMs,
      cache: (res.headers.get('x-sesi-cache') || res.headers.get('cf-cache-status') || '').toUpperCase(),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      bytes: 0,
      elapsedMs: performance.now() - start,
      cache: '',
      error: err?.cause?.code || err?.name || 'ERR',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function warmup() {
  const endpoints = [
    `${BASE_URL}/`,
    `${BASE_URL}/api/public/infographics`,
    `${BASE_URL}/api/public/glossary`,
    `${BASE_URL}/api/public/leaderboard?month=2026-12`,
    `${BASE_URL}/api/public/quiz?type=summary`,
  ];

  console.log(`Warming up ${BASE_URL}...`);
  let samplePosterUrl = null;

  for (const ep of endpoints) {
    const res = await fetch(ep);
    const text = await res.text();
    const cacheHdr = res.headers.get('x-sesi-cache') || res.headers.get('cf-cache-status') || '-';
    console.log(`  warmup ${ep.replace(BASE_URL, '')} -> HTTP ${res.status} | ${(text.length / 1024).toFixed(1)} KB | cache=${cacheHdr}`);
    if (ep.endsWith('/infographics') && res.ok) {
      try {
        const rows = JSON.parse(text);
        const first = rows.find(r => typeof r.ImageUrl === 'string' && r.ImageUrl.startsWith('/api/public/poster-image'));
        if (first) samplePosterUrl = `${BASE_URL}${first.ImageUrl}`;
      } catch {
        // ignore
      }
    }
  }

  if (samplePosterUrl) {
    const r = await timedGet(samplePosterUrl);
    console.log(`  warmup poster-image -> HTTP ${r.status} | ${(r.bytes / 1024).toFixed(1)} KB | cache=${r.cache || '-'} | ${r.elapsedMs.toFixed(0)}ms`);
    // Second hit ensures edge cache populated
    const r2 = await timedGet(samplePosterUrl);
    console.log(`  warmup poster-image (2nd) -> HTTP ${r2.status} | ${(r2.bytes / 1024).toFixed(1)} KB | cache=${r2.cache || '-'} | ${r2.elapsedMs.toFixed(0)}ms`);
  }

  return [
    { weight: 30, name: 'infographics', url: `${BASE_URL}/api/public/infographics` },
    { weight: 20, name: 'glossary', url: `${BASE_URL}/api/public/glossary` },
    { weight: 20, name: 'leaderboard', url: `${BASE_URL}/api/public/leaderboard?month=2026-12` },
    { weight: 10, name: 'quiz-summary', url: `${BASE_URL}/api/public/quiz?type=summary` },
    { weight: 20, name: samplePosterUrl ? 'poster-image' : 'home-html', url: samplePosterUrl || `${BASE_URL}/` },
  ];
}

function pickTarget(targets, idx) {
  const total = targets.reduce((s, t) => s + t.weight, 0);
  let r = idx % total;
  for (const t of targets) {
    if (r < t.weight) return t;
    r -= t.weight;
  }
  return targets[0];
}

async function runStage({ label, total, concurrency }, targets) {
  const start = performance.now();
  const results = new Array(total);
  let nextIdx = 0;

  const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
    while (true) {
      const i = nextIdx;
      nextIdx += 1;
      if (i >= total) break;
      const target = pickTarget(targets, i);
      results[i] = await timedGet(target.url);
    }
  });
  await Promise.all(workers);
  const totalSec = (performance.now() - start) / 1000;

  const okCount = results.filter(r => r.ok).length;
  const errCount = results.length - okCount;
  const hitCount = results.filter(r => r.cache.includes('HIT')).length;
  const apiResults = results.filter(r => r.cache);
  const totalBytes = results.reduce((s, r) => s + r.bytes, 0);
  const latencies = results.map(r => r.elapsedMs).sort((a, b) => a - b);

  const statusCounts = {};
  for (const r of results) {
    const k = r.status === 0 ? (r.error || 'NET_ERR') : `HTTP_${r.status}`;
    statusCounts[k] = (statusCounts[k] || 0) + 1;
  }

  console.log(`\nStage ${label}:`);
  console.log(`  Requests:   ${results.length} in ${totalSec.toFixed(2)}s (${(results.length / totalSec).toFixed(1)} req/s)`);
  console.log(`  Success:    ${okCount}/${results.length} (${((okCount / results.length) * 100).toFixed(2)}%) | Errors: ${errCount}`);
  console.log(`  Cache HIT:  ${hitCount}/${apiResults.length || results.length} (${((hitCount / (apiResults.length || results.length)) * 100).toFixed(1)}%)`);
  console.log(`  Data Xfer:  ${(totalBytes / (1024 * 1024)).toFixed(2)} MB total (avg ${(totalBytes / results.length / 1024).toFixed(1)} KB/req)`);
  console.log(
    `  Latency ms: p50=${percentile(latencies, 50).toFixed(0)} | p95=${percentile(latencies, 95).toFixed(0)} | p99=${percentile(latencies, 99).toFixed(0)} | max=${percentile(latencies, 100).toFixed(0)}`
  );
  console.log(`  Statuses:   ${JSON.stringify(statusCounts)}`);
}

async function main() {
  const targets = await warmup();
  // Second warmup pass guarantees every endpoint is cached across the edge PoP before stage 500
  await Promise.all(targets.map(t => timedGet(t.url)));

  for (const stage of STAGES) {
    await runStage(stage, targets);
  }
}

main().catch(err => {
  console.error('Load test failed:', err);
  process.exit(1);
});
