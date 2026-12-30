import { isMathFormula, parseChartData, unpackPosterImages } from '../domain/glossaryModel';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const MONTH_ORDER = {
  Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function sanitizeImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

/**
 * Render a vector inline SVG trend chart for PDF/print output so graphs
 * never disappear when saved or printed.
 */
export function buildChartSvgHtml(rawChartData, term = '', yAxisFormat = '') {
  const parsed = parseChartData(rawChartData);
  if (parsed.length === 0) return '';

  const years = [...new Set(parsed.map(d => parseInt(d.year, 10)).filter(Number.isFinite))].sort((a, b) => b - a);
  const latestYear = years[0];
  const points = (latestYear ? parsed.filter(d => parseInt(d.year, 10) === latestYear) : [...parsed])
    .sort((a, b) => (MONTH_ORDER[a.month] || 99) - (MONTH_ORDER[b.month] || 99));

  if (points.length === 0) return '';

  const width = 560;
  const height = 190;
  const padL = 48;
  const padR = 22;
  const padT = 26;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = points.map(p => Number(p.value) || 0);
  const rawMin = Math.min(...vals, 0);
  const rawMax = Math.max(...vals, 1);
  const span = rawMax - rawMin || 1;
  const yMax = rawMax + span * 0.12;
  const yMin = rawMin < 0 ? rawMin - span * 0.08 : 0;
  const ySpan = yMax - yMin || 1;

  const xAt = (idx) => (points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW);
  const yAt = (v) => padT + plotH - ((v - yMin) / ySpan) * plotH;

  const coords = points.map((p, idx) => ({
    x: xAt(idx),
    y: yAt(Number(p.value) || 0),
    val: Number(p.value) || 0,
    month: String(p.month || ''),
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const baseY = yAt(0).toFixed(1);
  const areaPath = coords.length > 1
    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`
    : '';

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(t => {
    const val = yMin + ySpan * t;
    const y = yAt(val).toFixed(1);
    const label = Number.isInteger(val) ? String(val) : val.toFixed(1);
    return `
      <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="${t === 0 ? '' : '3 3'}" />
      <text x="${padL - 8}" y="${(Number(y) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#64748b" font-weight="600">${escapeHtml(label)}</text>
    `;
  }).join('');

  const markers = coords.map(c => {
    const valLabel = Number.isInteger(c.val) ? String(c.val) : c.val.toFixed(2);
    return `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="#059669" stroke="#ffffff" stroke-width="1.5" />
      <text x="${c.x.toFixed(1)}" y="${(c.y - 8).toFixed(1)}" text-anchor="middle" font-size="9" fill="#0f172a" font-weight="700">${escapeHtml(valLabel)}</text>
      <text x="${c.x.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="9.5" fill="#475569" font-weight="700">${escapeHtml(c.month)}</text>
    `;
  }).join('');

  const caption = [
    term ? `${term} Trend` : 'Performance Trend',
    latestYear ? `(${latestYear})` : '',
    yAxisFormat ? `• ${yAxisFormat}` : '',
  ].filter(Boolean).join(' ');

  return `
    <div class="chart-box" style="margin-top:16px;padding:12px 14px;border:1px solid #cbd5e1;border-radius:12px;background:#ffffff;page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
      <div style="font-size:10px;font-weight:800;color:#059669;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">
        📈 ${escapeHtml(caption)}
      </div>
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="${escapeHtml(caption)}" style="display:block;max-width:100%;height:auto;">
        ${gridTicks}
        ${areaPath ? `<path d="${areaPath}" fill="rgba(16, 185, 129, 0.16)" />` : ''}
        <path d="${linePath}" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        ${markers}
      </svg>
    </div>
  `;
}

export function buildPdfWatermarkHtml(watermarkText) {
  const label = String(watermarkText || '').trim();
  if (!label) return '';

  const approxWidth = Math.max(240, label.length * 8.5 + 80);
  return `
    <div class="pdf-watermark-layer" aria-hidden="true">
      <svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="display:block;width:100%;height:100%;">
        <defs>
          <pattern id="sesi-pdf-wm-pattern" width="${approxWidth}" height="150" patternUnits="userSpaceOnUse" patternTransform="rotate(-26)">
            <text
              x="${approxWidth / 2}"
              y="75"
              fill="#0f172a"
              font-size="13"
              font-weight="700"
              font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
              text-anchor="middle"
              dominant-baseline="middle"
              letter-spacing="0.06em"
            >${escapeHtml(label)}</text>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sesi-pdf-wm-pattern)" />
      </svg>
    </div>
  `;
}

function buildWatermarkStyle(watermarkText) {
  if (!String(watermarkText || '').trim()) return '';
  return `
    .pdf-watermark-layer {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 9999;
      opacity: 0.09;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .pdf-watermark {
      margin-top: 12px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #94a3b8;
    }
  `;
}

export function exportBookmarksToPdf(bookmarks = [], options = {}) {
  if (bookmarks.length === 0) return;
  const { watermarkText = '', headingLabel = 'Saved Bookmarks Archive' } = options || {};

  const pdfWin = window.open('', '_blank');
  if (!pdfWin) {
    alert('Please allow popups to download / save your bookmarks as PDF.');
    return;
  }

  const dictItems = bookmarks.filter(b => b.type === 'glossary');
  const posterItems = bookmarks.filter(b => b.type === 'poster');

  pdfWin.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>SESI INSIGHT Reference Guide - ${escapeHtml(headingLabel)}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        * { box-sizing: border-box; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { margin: 0; padding: 40px; color: #0f172a; background: #fff; line-height: 1.5; }
        .no-print { margin-bottom: 24px; display: flex; justify-content: flex-start; }
        .back-btn { background: #0f172a; color: #fff; padding: 12px 20px; border: none; border-radius: 12px; font-weight: bold; font-size: 16px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
        .back-btn:hover { background: #1e293b; }
        .header { border-bottom: 3px solid #059669; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header-title { font-size: 28px; font-weight: 900; color: #0f172a; margin: 0; }
        .header-sub { font-size: 12px; font-weight: 700; color: #059669; text-transform: uppercase; letter-spacing: 0.1em; }
        .header-meta { font-size: 12px; color: #64748b; text-align: right; }
        .section-title { font-size: 18px; font-weight: 800; color: #059669; text-transform: uppercase; letter-spacing: 0.05em; border-left: 4px solid #059669; padding-left: 12px; margin: 36px 0 18px 0; }
        .dict-grid { display: grid; grid-template-columns: 1fr; gap: 18px; }
        .dict-card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; page-break-inside: avoid; background: #f8fafc; }
        .dict-cat { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #059669; background: #d1fae5; padding: 3px 8px; border-radius: 6px; display: inline-block; margin-bottom: 8px; }
        .dict-term { font-size: 20px; font-weight: 900; margin: 0 0 8px 0; color: #0f172a; }
        .dict-desc { font-size: 13px; color: #334155; white-space: pre-wrap; margin-bottom: 12px; }
        .dict-formula { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; font-weight: 700; background: #e2e8f0; padding: 10px; border-radius: 8px; color: #0f172a; border-left: 3px solid #059669; margin-top: 12px; }
        .poster-item { border: 1px solid #cbd5e1; border-radius: 16px; padding: 24px; margin-bottom: 30px; page-break-inside: avoid; }
        .poster-title { font-size: 22px; font-weight: 900; margin: 0 0 8px 0; color: #0f172a; }
        .poster-desc { font-size: 14px; color: #475569; margin-bottom: 16px; white-space: pre-wrap; }
        .poster-images { display: flex; flex-direction: column; gap: 16px; align-items: center; }
        .poster-images img { max-width: 100%; max-height: 600px; object-fit: contain; border-radius: 8px; border: 1px solid #e2e8f0; }
        ${buildWatermarkStyle(watermarkText)}
        @media print {
          body { padding: 0; }
          .no-print { display: none !important; }
          .page-break { page-break-before: always; }
        }
      </style>
    </head>
    <body>
      ${buildPdfWatermarkHtml(watermarkText)}
      <div class="no-print">
        <button id="sesi-pdf-back-btn" class="back-btn" type="button">← Back to App</button>
      </div>
      <div class="header">
        <div>
          <div class="header-sub">SESI INSIGHT • Corporate Reference Guide</div>
          <h1 class="header-title">${escapeHtml(headingLabel)}</h1>
        </div>
        <div class="header-meta">
          Generated on ${escapeHtml(new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }))}<br/>
          Total Bookmarks: ${bookmarks.length}
        </div>
      </div>
  `);

  if (dictItems.length > 0) {
    pdfWin.document.write(`<h2 class="section-title">Dictionary Reference</h2><div class="dict-grid">`);
    dictItems.forEach(bm => {
      const cat = bm.cat || bm.category || 'Dictionary';
      const titleStr = bm.term || bm.title || '';
      const fullStr = bm.full || bm.fullName || '';
      const descStr = bm.desc || bm.description || '';
      const yFmt = bm.yAxisFormat || bm.formulaNotations || '';
      const chartHtml = buildChartSvgHtml(bm.chartData, titleStr, yFmt);

      pdfWin.document.write(`<div class="dict-card">`);
      pdfWin.document.write(`<div class="dict-cat">${escapeHtml(cat)}</div>`);
      pdfWin.document.write(
        `<h3 class="dict-term">${escapeHtml(titleStr)}${fullStr && !titleStr.includes(' ') ? ` <span style="font-size:14px;color:#64748b;font-weight:600;margin-left:8px;">(${escapeHtml(fullStr)})</span>` : ''}</h3>`
      );
      pdfWin.document.write(`<div class="dict-desc">${escapeHtml(descStr)}</div>`);
      if (chartHtml) {
        pdfWin.document.write(chartHtml);
      }
      if (isMathFormula(bm.formula)) {
        pdfWin.document.write(`<div class="dict-formula">📐 ${escapeHtml(bm.formula)}</div>`);
      }
      pdfWin.document.write(`</div>`);
    });
    pdfWin.document.write(`</div>`);
  }

  if (posterItems.length > 0) {
    pdfWin.document.write(`<h2 class="section-title">Infographic Posters</h2>`);
    posterItems.forEach(bm => {
      pdfWin.document.write(`<div class="poster-item">`);
      pdfWin.document.write(`<h3 class="poster-title">${escapeHtml(bm.title)}</h3>`);
      if (bm.division) {
        pdfWin.document.write(`<div class="poster-desc" style="font-weight:700;">Posted by ${escapeHtml(bm.division)}</div>`);
      }
      if (bm.description) {
        pdfWin.document.write(`<div class="poster-desc">${escapeHtml(bm.description)}</div>`);
      }
      pdfWin.document.write(`<div class="poster-images">`);
      const allImgs = unpackPosterImages(bm).map(sanitizeImageUrl).filter(Boolean);
      allImgs.forEach(img => {
        pdfWin.document.write(`<img src="${escapeHtml(img)}" alt="${escapeHtml(bm.title)}" />`);
      });
      pdfWin.document.write(`</div></div>`);
    });
  }

  pdfWin.document.write(`
    <div style="margin-top:48px; text-align:center; font-size:12px; color:#94a3b8; border-top:1px solid #e2e8f0; padding-top:20px;">
      SESI INSIGHT • Sabah Electricity Supply Industry • ONE GRID. ONE TEAM. ONE SE
      ${watermarkText ? `<div class="pdf-watermark">${escapeHtml(watermarkText)}</div>` : ''}
    </div>
  </body></html>`);

  pdfWin.document.close();
  pdfWin.document.getElementById('sesi-pdf-back-btn')?.addEventListener('click', () => pdfWin.close());
  setTimeout(() => pdfWin.print(), 300);
}

export function exportSingleTermToPdf(activeBookmark, catMeta, options = {}) {
  if (typeof window === 'undefined' || !activeBookmark) return;
  const { watermarkText = '' } = options || {};

  const pdfWin = window.open('', '_blank');
  if (!pdfWin) {
    alert('Please allow popups to export to PDF.');
    return;
  }

  const term = activeBookmark.term || '';
  const full = activeBookmark.full || activeBookmark.fullName || '';
  const cat = activeBookmark.cat || activeBookmark.category || 'Dictionary';
  const desc = activeBookmark.desc || activeBookmark.description || '';
  const yFmt = activeBookmark.yAxisFormat || activeBookmark.formulaNotations || '';
  const chartHtml = buildChartSvgHtml(activeBookmark.chartData, term, yFmt);
  const safeMeaningsHtml = activeBookmark.formulaTermMeanings
    ? escapeHtml(activeBookmark.formulaTermMeanings).replace(/\n/g, '<br/>')
    : '';

  pdfWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(term || 'Term')} - SESI INSIGHT Dictionary</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 40px auto; padding: 20px; color: #1e293b; }
    h1 { font-size: 28px; margin: 0; }
    h2 { font-size: 18px; color: #475569; font-weight: 600; margin: 4px 0 16px; }
    .badge { display: inline-block; background: #ecfdf5; color: #059669; font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 20px; margin-bottom: 12px; }
    .section-label { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #94a3b8; font-weight: 700; margin-top: 16px; }
    .desc { font-size: 15px; line-height: 1.7; color: #334155; margin-top: 4px; white-space: pre-wrap; }
    .formula-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-top: 12px; font-family: monospace; font-size: 14px; font-weight: 700; color: #0f172a; }
    .meanings { font-size: 13px; color: #475569; margin-top: 8px; line-height: 1.6; }
    .footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8; text-align: center; }
    ${buildWatermarkStyle(watermarkText)}
    @media print { body { margin: 20px; } .no-print { display: none !important; } }
  </style>
</head>
<body>
  ${buildPdfWatermarkHtml(watermarkText)}
  <div class="no-print" style="margin-bottom: 20px; display: flex; justify-content: flex-start;">
    <button id="sesi-pdf-back-btn" type="button" style="background: #0f172a; color: white; padding: 12px 20px; border: none; border-radius: 12px; font-weight: bold; cursor: pointer; font-size: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
      ← Back to App
    </button>
  </div>
  <div class="badge">${escapeHtml(catMeta?.emoji || '📖')} ${escapeHtml(cat)}</div>
  <h1>${escapeHtml(term)}</h1>
  ${full && !term.includes(' ') ? `<h2>${escapeHtml(full)}</h2>` : ''}
  <div class="section-label">Definition</div>
  <div class="desc">${escapeHtml(desc)}</div>
  ${chartHtml}
  ${isMathFormula(activeBookmark.formula) ? `<div class="formula-box">📐 ${escapeHtml(activeBookmark.formula)}</div>` : ''}
  ${safeMeaningsHtml ? `<div class="section-label">Term Meanings</div><div class="meanings">${safeMeaningsHtml}</div>` : ''}
  <div class="footer">
    SESI INSIGHT Dictionary • Sabah Electricity Supply Industry • ${escapeHtml(new Date().toLocaleDateString())}
    ${watermarkText ? `<div class="pdf-watermark">${escapeHtml(watermarkText)}</div>` : ''}
  </div>
</body>
</html>`);

  pdfWin.document.close();
  pdfWin.document.getElementById('sesi-pdf-back-btn')?.addEventListener('click', () => pdfWin.close());
  setTimeout(() => pdfWin.print(), 300);
}
