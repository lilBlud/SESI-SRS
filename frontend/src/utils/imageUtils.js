/**
 * Convert a base64 data URI directly to a Blob without calling fetch()
 * (avoids Content-Security-Policy connect-src errors on data: URLs).
 */
export function dataUrlToBlob(dataUrl) {
  const str = String(dataUrl || '');
  const commaIdx = str.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid data URL');
  }
  const header = str.slice(0, commaIdx);
  const base64 = str.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;,]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function triggerDownload(blob, filename) {
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename || 'sesi-post.png';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(blobUrl);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!String(src || '').startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err || new Error('Failed to load image'));
    img.src = src;
  });
}

function drawTiledWatermark(ctx, width, height, watermarkText) {
  const label = String(watermarkText || '').trim();
  if (!label) return;

  const fontSize = Math.max(16, Math.round(Math.min(width, height) * 0.032));
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const stepX = Math.max(fontSize * 12, ctx.measureText(label).width + fontSize * 4);
  const stepY = Math.max(fontSize * 7, fontSize * 8);

  ctx.translate(width / 2, height / 2);
  ctx.rotate((-28 * Math.PI) / 180);

  const diag = Math.hypot(width, height);
  for (let y = -diag; y <= diag; y += stepY) {
    for (let x = -diag; x <= diag; x += stepX) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.fillText(label, x + 1, y + 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fillText(label, x, y);
    }
  }
  ctx.restore();
}

export function formatUserIdWatermark(user) {
  return String(user?.staffId || user?.email || user?.fullName || 'SE Staff').trim();
}

export function formatStaffWatermark(user) {
  return `${formatUserIdWatermark(user)} • SE Internal`;
}

/**
 * Utility to download an image from a URL or base64 data URI to the user's device.
 * Decodes data: URIs locally to preserve strict CSP, and optionally composites a
 * tiled diagonal Staff ID watermark via HTML Canvas before saving.
 */
export async function saveImage(url, filename, options = {}) {
  if (!url) return;
  const { watermarkText = '' } = options || {};
  const isDataUrl = String(url).startsWith('data:');

  try {
    if (watermarkText && typeof document !== 'undefined') {
      try {
        const img = await loadImageElement(url);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (ctx && canvas.width > 0 && canvas.height > 0) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          drawTiledWatermark(ctx, canvas.width, canvas.height, watermarkText);
          const mime = isDataUrl && /^data:image\/jpe?g/i.test(url) ? 'image/jpeg' : 'image/png';
          const quality = mime === 'image/jpeg' ? 0.92 : undefined;
          const watermarkedBlob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
          if (watermarkedBlob) {
            triggerDownload(watermarkedBlob, filename || 'sesi-post.png');
            return;
          }
        }
      } catch (canvasErr) {
        console.warn('Watermark canvas export failed, falling back to direct download:', canvasErr);
      }
    }

    if (isDataUrl) {
      triggerDownload(dataUrlToBlob(url), filename || 'sesi-post.png');
      return;
    }

    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) throw new Error('Network error');
    const blob = await response.blob();
    triggerDownload(blob, filename || 'sesi-post.png');
  } catch (err) {
    console.error('Failed to download image:', err);
    alert('Failed to save image automatically. You may need to right-click (or long-press) the image and save it manually.');
  }
}
