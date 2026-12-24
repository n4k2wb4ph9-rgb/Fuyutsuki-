export type CardWatchStatus =
  | 'watching'
  | 'rewatching'
  | 'completed'
  | 'paused'
  | 'dropped'
  | 'planToWatch'
  | null
  | undefined;

export interface DominantColor {
  r: number;
  g: number;
  b: number;
  hex: string;
  edgeCss: string;
  borderCss: string;
}

export const DEFAULT_DOMINANT_COLOR: DominantColor = {
  r: 58,
  g: 70,
  b: 89,
  hex: '#3a4659',
  edgeCss: 'rgb(58, 70, 89)',
  borderCss: 'rgba(130, 148, 176, 0.45)',
};

/** Formats a completion timestamp as lowercase en-US (e.g. "nov 8, 2026"). */
export function formatCardDate(timestamp: number | null | undefined): string | null {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
    return null;
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
    .format(date)
    .toLowerCase();
}

/** Maps watch status + episode progress to the collectible card back label. */
export function deriveCardStatus(input: {
  status?: CardWatchStatus;
  currentEpisode?: number | null;
  completedAt?: number | null;
}): string {
  if (input.status === 'completed' || (typeof input.completedAt === 'number' && input.completedAt > 0 && input.status !== 'watching' && input.status !== 'rewatching')) {
    return 'completed';
  }
  if (input.status === 'watching' || input.status === 'rewatching') {
    const ep =
      typeof input.currentEpisode === 'number' && Number.isFinite(input.currentEpisode) && input.currentEpisode > 0
        ? Math.floor(input.currentEpisode)
        : null;
    return ep ? `watching · ep ${ep}` : 'watching';
  }
  return 'not started';
}

/**
 * Only auto-record completion when metadata confirms the series is FINISHED with a
 * known episode count (or is a movie) AND the user reached >=90% or ended on the final episode.
 */
export function canAutoCompleteOnWatch(input: {
  totalEpisodes?: number | null;
  animeStatus?: string | null;
  isMovie?: boolean;
  currentEpisode?: number | null;
  currentTime?: number | null;
  duration?: number | null;
  ended?: boolean;
}): boolean {
  const watchedThreshold =
    input.ended === true ||
    (typeof input.duration === 'number' &&
      Number.isFinite(input.duration) &&
      input.duration > 0 &&
      typeof input.currentTime === 'number' &&
      Number.isFinite(input.currentTime) &&
      input.currentTime >= input.duration * 0.9);

  if (!watchedThreshold) return false;

  if (input.isMovie) {
    return true;
  }

  const normalizedStatus = (input.animeStatus || '').trim().toUpperCase();
  if (normalizedStatus !== 'FINISHED') {
    return false;
  }

  const total = input.totalEpisodes;
  if (typeof total !== 'number' || !Number.isInteger(total) || total <= 0) {
    return false;
  }

  const currentEp = input.currentEpisode;
  if (typeof currentEp !== 'number' || !Number.isInteger(currentEp) || currentEp < total) {
    return false;
  }

  return true;
}

/** Always preserves the first valid completion timestamp across rewatches/manual re-marks. */
export function shouldPreserveCompletedAt(
  existing: number | null | undefined,
  candidate: number
): { value: number; preserved: boolean } {
  if (typeof existing === 'number' && Number.isFinite(existing) && existing > 0) {
    return { value: existing, preserved: true };
  }
  return { value: candidate, preserved: false };
}

export function normalizeCardSlug(title: string | null | undefined): string {
  const cleaned = (title || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'anime';
}

export function buildShareFilename(title: string | null | undefined): string {
  return `fuyutsuki-${normalizeCardSlug(title)}.png`;
}

export function buildShareTitle(title: string, rating: number | null): string {
  const safeTitle = title.trim() || 'Anime';
  if (typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 10) {
    return `${safeTitle} — ${rating}/10 on Fuyutsuki`;
  }
  return `${safeTitle} on Fuyutsuki`;
}

export function truncateUsername(raw: string | null | undefined, maxLength = 16): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Guest';
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export function computeCardScale(viewportHeight: number, isDesktop: boolean): number {
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 812;
  const maxScale = isDesktop ? 1.2 : 1;
  return Math.max(0.62, Math.min(maxScale, safeH / 812));
}

export function snapRotationAngle(angleDeg: number): number {
  if (!Number.isFinite(angleDeg)) return 0;
  return Math.round(angleDeg / 180) * 180;
}

export function isBackFaceVisible(angleDeg: number): boolean {
  const mod = ((angleDeg % 360) + 360) % 360;
  return mod > 90 && mod < 270;
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

/** Extracts an aesthetically balanced dominant color from RGBA pixel bytes. */
export function extractDominantColor(data: Uint8ClampedArray | number[]): DominantColor {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let weightSum = 0;

  for (let i = 0; i + 3 < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luminance < 18 || luminance > 240) continue;
    const sat = max === 0 ? 0 : (max - min) / max;
    const weight = 0.25 + sat * 1.5;
    rSum += r * weight;
    gSum += g * weight;
    bSum += b * weight;
    weightSum += weight;
  }

  if (weightSum <= 0) return DEFAULT_DOMINANT_COLOR;

  const r = Math.round(rSum / weightSum);
  const g = Math.round(gSum / weightSum);
  const b = Math.round(bSum / weightSum);
  // Slightly lighten border tint so it reads nicely against pure black.
  const br = Math.min(255, Math.round(r + (255 - r) * 0.28));
  const bg = Math.min(255, Math.round(g + (255 - g) * 0.28));
  const bb = Math.min(255, Math.round(b + (255 - b) * 0.28));

  return {
    r,
    g,
    b,
    hex: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`,
    edgeCss: `rgb(${r}, ${g}, ${b})`,
    borderCss: `rgba(${br}, ${bg}, ${bb}, 0.48)`,
  };
}
