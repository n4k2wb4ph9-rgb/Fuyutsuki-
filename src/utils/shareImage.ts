import {
  DEFAULT_DOMINANT_COLOR,
  buildShareFilename,
  buildShareTitle,
  extractDominantColor,
  truncateUsername,
  type DominantColor,
} from './collectibleCard';

export interface ShareImageOptions {
  title: string;
  posterUrl?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  rating: number | null;
  dominantColor?: DominantColor;
}

export interface GeneratedShareImage {
  blob: Blob;
  objectUrl: string;
  filename: string;
  shareTitle: string;
  width: number;
  height: number;
}

const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1350;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI / 4) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ['Untitled'];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Remaining words go into last line with ellipsis if needed
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(ctx.measureText(rest).width > maxWidth ? `${clipped}…` : rest);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

async function fetchProxiedBitmap(url: string | null | undefined, signal?: AbortSignal): Promise<ImageBitmap | null> {
  if (!url || typeof window === 'undefined') return null;
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const proxied = `/api/img?url=${encodeURIComponent(url)}`;
    const response = await fetch(proxied, { signal });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) return null;
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob);
    }
    return null;
  } catch {
    return null;
  }
}

export async function extractDominantColorFromPoster(
  posterUrl: string | null | undefined,
  signal?: AbortSignal
): Promise<DominantColor> {
  const bitmap = await fetchProxiedBitmap(posterUrl, signal);
  if (!bitmap) return DEFAULT_DOMINANT_COLOR;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 72;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_DOMINANT_COLOR;
    ctx.drawImage(bitmap, 0, 0, 48, 72);
    const data = ctx.getImageData(0, 0, 48, 72).data;
    return extractDominantColor(data);
  } catch {
    return DEFAULT_DOMINANT_COLOR;
  } finally {
    bitmap.close();
  }
}

export async function generateCollectibleSharePng(
  options: ShareImageOptions,
  signal?: AbortSignal
): Promise<GeneratedShareImage> {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  const posterBitmap = await fetchProxiedBitmap(options.posterUrl, signal);
  const avatarBitmap = await fetchProxiedBitmap(options.avatarUrl, signal);

  let dominant = options.dominantColor ?? DEFAULT_DOMINANT_COLOR;
  if (posterBitmap && !options.dominantColor) {
    try {
      const sample = document.createElement('canvas');
      sample.width = 32;
      sample.height = 48;
      const sctx = sample.getContext('2d', { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(posterBitmap, 0, 0, 32, 48);
        dominant = extractDominantColor(sctx.getImageData(0, 0, 32, 48).data);
      }
    } catch {
      dominant = DEFAULT_DOMINANT_COLOR;
    }
  }

  // Solid pure black background with subtle dominant-color vignette
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const glow = ctx.createRadialGradient(
    CANVAS_WIDTH / 2,
    560,
    80,
    CANVAS_WIDTH / 2,
    560,
    680
  );
  glow.addColorStop(0, `rgba(${dominant.r}, ${dominant.g}, ${dominant.b}, 0.22)`);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Top Fuyutsuki wordmark + star mark
  const fontStack = '-apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, system-ui, sans-serif';
  ctx.font = `700 44px ${fontStack}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  const wordmarkText = 'Fuyutsuki';
  const wordmarkWidth = ctx.measureText(wordmarkText).width;
  const markSize = 36;
  const gap = 14;
  const headerStartX = (CANVAS_WIDTH - (wordmarkWidth + markSize + gap)) / 2;
  drawFourPointStar(ctx, headerStartX + markSize / 2, 108, 16, 4.5, '#FFFFFF');
  ctx.textAlign = 'left';
  ctx.fillText(wordmarkText, headerStartX + markSize + gap, 109);

  // Username row
  const displayName = truncateUsername(options.username, 16);
  ctx.font = `600 32px ${fontStack}`;
  const nameWidth = ctx.measureText(displayName).width;
  const avatarR = 24;
  const userGap = 16;
  const userStartX = (CANVAS_WIDTH - (avatarR * 2 + userGap + nameWidth)) / 2;
  const userCy = 194;

  ctx.save();
  ctx.beginPath();
  ctx.arc(userStartX + avatarR, userCy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  if (avatarBitmap) {
    ctx.drawImage(
      avatarBitmap,
      userStartX,
      userCy - avatarR,
      avatarR * 2,
      avatarR * 2
    );
  } else {
    ctx.fillStyle = '#141414';
    ctx.fillRect(userStartX, userCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 22px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(displayName.charAt(0).toUpperCase() || 'G', userStartX + avatarR, userCy + 1);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(userStartX + avatarR, userCy, avatarR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `600 32px ${fontStack}`;
  ctx.textAlign = 'left';
  ctx.fillText(displayName, userStartX + avatarR * 2 + userGap, userCy + 1);

  // Centered 2:3 Poster Card
  const posterW = 480;
  const posterH = 720;
  const posterX = (CANVAS_WIDTH - posterW) / 2;
  const posterY = 262;
  const posterRadius = 32;

  ctx.save();
  drawRoundedRect(ctx, posterX, posterY, posterW, posterH, posterRadius);
  ctx.clip();
  if (posterBitmap) {
    const srcRatio = posterBitmap.width / posterBitmap.height;
    const dstRatio = posterW / posterH;
    let sx = 0;
    let sy = 0;
    let sw = posterBitmap.width;
    let sh = posterBitmap.height;
    if (srcRatio > dstRatio) {
      sw = posterBitmap.height * dstRatio;
      sx = (posterBitmap.width - sw) / 2;
    } else {
      sh = posterBitmap.width / dstRatio;
      sy = (posterBitmap.height - sh) / 2;
    }
    ctx.drawImage(posterBitmap, sx, sy, sw, sh, posterX, posterY, posterW, posterH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(posterX, posterY, posterX + posterW, posterY + posterH);
    fallbackGrad.addColorStop(0, '#121214');
    fallbackGrad.addColorStop(1, '#050506');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(posterX, posterY, posterW, posterH);
    drawFourPointStar(ctx, CANVAS_WIDTH / 2, posterY + posterH / 2 - 44, 28, 8, 'rgba(255,255,255,0.32)');
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `700 34px ${fontStack}`;
    ctx.textAlign = 'center';
    const fbLines = wrapLines(ctx, options.title, posterW - 72, 3);
    fbLines.forEach((line, idx) => {
      ctx.fillText(line, CANVAS_WIDTH / 2, posterY + posterH / 2 + 24 + idx * 44);
    });
  }
  ctx.restore();

  // Inner tinted border
  ctx.save();
  drawRoundedRect(ctx, posterX, posterY, posterW, posterH, posterRadius);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = dominant.borderCss;
  ctx.stroke();
  ctx.restore();

  // Title (max 2 lines)
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const titleLines = wrapLines(ctx, options.title, 860, 2);
  let cursorY = posterY + posterH + 46;
  for (const line of titleLines) {
    ctx.fillText(line, CANVAS_WIDTH / 2, cursorY);
    cursorY += 54;
  }

  // Rating row
  const ratingY = titleLines.length > 1 ? cursorY + 26 : cursorY + 46;
  ctx.textBaseline = 'middle';
  if (typeof options.rating === 'number' && options.rating >= 1 && options.rating <= 10) {
    const scoreText = String(options.rating);
    ctx.font = `700 92px ${fontStack}`;
    const scoreWidth = ctx.measureText(scoreText).width;
    const badgeR = 36;
    const rGap = 20;
    const startX = (CANVAS_WIDTH - (scoreWidth + rGap + badgeR * 2)) / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(scoreText, startX, ratingY);

    const badgeCx = startX + scoreWidth + rGap + badgeR;
    ctx.beginPath();
    ctx.arc(badgeCx, ratingY, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    drawFivePointStar(ctx, badgeCx, ratingY + 1, 21, 9, '#000000');

    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.font = `500 28px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText('my rating', CANVAS_WIDTH / 2, ratingY + 66);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = `600 54px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText('—', CANVAS_WIDTH / 2, ratingY);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `500 28px ${fontStack}`;
    ctx.fillText('not rated yet', CANVAS_WIDTH / 2, ratingY + 52);
  }

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.font = `500 24px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.fillText('Fuyutsuki', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 54);

  posterBitmap?.close();
  avatarBitmap?.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Failed to encode PNG share image'));
    }, 'image/png');
  });

  return {
    blob,
    objectUrl: URL.createObjectURL(blob),
    filename: buildShareFilename(options.title),
    shareTitle: buildShareTitle(options.title, options.rating),
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  };
}
