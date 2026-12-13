export interface ProfileColorPalette {
  topGlow: string;
  midGlow: string;
  bottomBg: string;
  deepBg: string;
  accentHex: string;
  sourceHex: string;
}

export type BannerPresetId = 'meadow' | 'sunset' | 'midnight' | 'sakura';

export interface BannerPresetDefinition {
  id: BannerPresetId;
  label: string;
  cssGradient: string;
  dominantHex: string;
}

export const BANNER_PRESETS: Record<BannerPresetId, BannerPresetDefinition> = {
  meadow: {
    id: 'meadow',
    label: 'Horizon Meadow',
    cssGradient:
      'linear-gradient(135deg, #0ea5e9 0%, #38bdf8 48%, #4ade80 65%, #166534 100%)',
    dominantHex: '#188894',
  },
  sunset: {
    id: 'sunset',
    label: 'Tokyo Sunset',
    cssGradient:
      'linear-gradient(135deg, #1e1b4b 0%, #7e22ce 45%, #f43f5e 80%, #fb923c 100%)',
    dominantHex: '#B8336A',
  },
  midnight: {
    id: 'midnight',
    label: 'Shibuya Rain',
    cssGradient:
      'linear-gradient(135deg, #020617 0%, #0f172a 45%, #1d4ed8 80%, #38bdf8 100%)',
    dominantHex: '#1D4ED8',
  },
  sakura: {
    id: 'sakura',
    label: 'Spring Sakura',
    cssGradient:
      'linear-gradient(135deg, #4c0519 0%, #9d174d 45%, #f472b6 80%, #fbcfe8 100%)',
    dominantHex: '#DB2777',
  },
};

export const ACTIVE_PROFILE_PALETTE_STORAGE_KEY = 'anikura_active_profile_palette_v1';

const DEFAULT_RGB = { r: 30, g: 98, b: 142 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseHexColor(
  hex: string
): { r: number; g: number; b: number } | null {
  const raw = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return {
      r: parseInt(raw[0] + raw[0], 16),
      g: parseInt(raw[1] + raw[1], 16),
      b: parseInt(raw[2] + raw[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
    };
  }
  return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(
  r: number,
  g: number,
  b: number
): { h: number; s: number; l: number } {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  h /= 6;

  return { h: h * 360, s, l };
}

export function hslToRgb(
  h: number,
  s: number,
  l: number
): { r: number; g: number; b: number } {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);

  if (sat === 0) {
    const val = Math.round(light * 255);
    return { r: val, g: val, b: val };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;

  return {
    r: Math.round(hue2rgb(p, q, hue + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hue) * 255),
    b: Math.round(hue2rgb(p, q, hue - 1 / 3) * 255),
  };
}

function hslHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

/**
 * Converts a dominant RGB sample from hero/cover artwork into a cohesive,
 * Apple Music-inspired deep dark multi-stop gradient palette while keeping
 * white foreground typography (>= 4.5:1) crisp and legible.
 */
export function deriveProfilePaletteFromRgb(
  r: number,
  g: number,
  b: number,
  accentOverride?: string
): ProfileColorPalette {
  const { h, s, l } = rgbToHsl(r, g, b);
  const sourceHex = rgbToHex(r, g, b);
  const isNeutral = s < 0.08;

  // Preserve the true hue of the artwork while regulating saturation and luminance
  const effectiveHue = isNeutral ? 215 : h;
  const topSat = isNeutral ? clamp(s + 0.12, 0.1, 0.18) : clamp(s * 0.92, 0.34, 0.72);
  const topLight = isNeutral
    ? clamp(l * 0.32, 0.16, 0.25)
    : clamp(0.18 + l * 0.2, 0.19, 0.33);

  const midSat = clamp(topSat * 0.92, 0.1, 0.64);
  const midLight = clamp(topLight * 0.68, 0.12, 0.22);

  const bottomSat = clamp(topSat * 0.84, 0.08, 0.54);
  const bottomLight = clamp(topLight * 0.38, 0.06, 0.11);

  const deepSat = clamp(topSat * 0.72, 0.06, 0.42);
  const deepLight = 0.04;

  const parsedAccent = accentOverride ? parseHexColor(accentOverride) : null;
  const accentHex = parsedAccent
    ? hslHex(effectiveHue, clamp(rgbToHsl(parsedAccent.r, parsedAccent.g, parsedAccent.b).s, 0.45, 0.9), clamp(rgbToHsl(parsedAccent.r, parsedAccent.g, parsedAccent.b).l, 0.74, 0.86))
    : isNeutral
      ? '#E2E8F0'
      : hslHex(effectiveHue, clamp(Math.max(s, 0.55), 0.48, 0.88), 0.78);

  return {
    topGlow: hslHex(effectiveHue, topSat, topLight),
    midGlow: hslHex(effectiveHue, midSat, midLight),
    bottomBg: hslHex(effectiveHue, bottomSat, bottomLight),
    deepBg: hslHex(effectiveHue, deepSat, deepLight),
    accentHex,
    sourceHex,
  };
}

export function deriveProfilePaletteFromHex(
  hex?: string | null
): ProfileColorPalette {
  const parsed = hex ? parseHexColor(hex) : null;
  if (!parsed) {
    return deriveProfilePaletteFromRgb(
      DEFAULT_RGB.r,
      DEFAULT_RGB.g,
      DEFAULT_RGB.b
    );
  }
  return deriveProfilePaletteFromRgb(parsed.r, parsed.g, parsed.b, hex || undefined);
}

export function isBannerPresetId(value?: string | null): value is BannerPresetId {
  return Boolean(
    value && Object.prototype.hasOwnProperty.call(BANNER_PRESETS, value)
  );
}

export function isImageUrlBanner(value?: string | null): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  );
}

/**
 * Samples dominant atmospheric color from RGBA image buffer, gently prioritizing
 * colorful tones and the lower half of the artwork so the hero-to-background
 * seam melts naturally into the lower edge color.
 */
export function sampleDominantRgbFromPixelData(
  data: Uint8ClampedArray,
  width: number = 0,
  height: number = 0
): { r: number; g: number; b: number } | null {
  if (!data || data.length < 4) return null;

  const totalPixels = Math.floor(data.length / 4);
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let totalWeight = 0;

  let fallbackR = 0;
  let fallbackG = 0;
  let fallbackB = 0;
  let fallbackWeight = 0;

  for (let i = 0; i < totalPixels; i += 1) {
    const offset = i * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const a = data[offset + 3];
    if (a < 128) continue;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = (max + min) / (2 * 255);
    const sat = max === min ? 0 : (max - min) / (max + min > 255 ? 510 - max - min : max + min);

    const rowFraction =
      width > 0 && height > 0 ? Math.floor(i / width) / Math.max(height - 1, 1) : 0.5;
    const bottomBias = rowFraction >= 0.45 ? 1.45 : 0.85;

    fallbackR += r * bottomBias;
    fallbackG += g * bottomBias;
    fallbackB += b * bottomBias;
    fallbackWeight += bottomBias;

    // Skip washed-out near-white and crushed black pixels when chromatic signal exists
    if (lum > 0.93 || lum < 0.06) continue;

    const vibrancyWeight = (0.35 + sat * 2.1) * bottomBias;
    sumR += r * vibrancyWeight;
    sumG += g * vibrancyWeight;
    sumB += b * vibrancyWeight;
    totalWeight += vibrancyWeight;
  }

  if (totalWeight > 0) {
    return {
      r: Math.round(sumR / totalWeight),
      g: Math.round(sumG / totalWeight),
      b: Math.round(sumB / totalWeight),
    };
  }

  if (fallbackWeight > 0) {
    return {
      r: Math.round(fallbackR / fallbackWeight),
      g: Math.round(fallbackG / fallbackWeight),
      b: Math.round(fallbackB / fallbackWeight),
    };
  }

  return null;
}

const imagePaletteCache = new Map<string, ProfileColorPalette>();

const KNOWN_NO_CORS_HOSTS = [
  's4.anilist.co',
  'cdn.myanimelist.net',
  'media.kitsu.io',
  'media.kitsu.app',
  'img.youtube.com',
];

function isKnownNoCorsUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return KNOWN_NO_CORS_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Route AniList CDN artwork through the app's public-upstream proxy for canvas sampling. */
export function paletteImageSource(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() === 's4.anilist.co' && parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port) {
      return `/api/proxy?url=${encodeURIComponent(parsed.href)}`;
    }
    if (isKnownNoCorsUrl(url)) return null;
  } catch {
    // Relative and data URLs can be loaded directly.
  }
  return url;
}

export async function extractPaletteFromImageUrl(
  imageUrl: string | undefined,
  fallbackPalette: ProfileColorPalette
): Promise<ProfileColorPalette> {
  const cleanUrl = (imageUrl || '').trim();
  if (!cleanUrl) return fallbackPalette;

  const cached = imagePaletteCache.get(cleanUrl);
  if (cached) return cached;

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallbackPalette;
  }

  // AniList's CDN does not allow canvas reads. The existing same-origin proxy
  // validates public upstreams and supplies CORS headers; other blocked CDNs
  // retain the supplied fallback rather than sending arbitrary URLs to it.
  const sourceUrl = paletteImageSource(cleanUrl);
  if (!sourceUrl) return fallbackPalette;

  return new Promise((resolve) => {
    const img = new Image();
    const isSameOriginOrData =
      sourceUrl.startsWith('data:') || (sourceUrl.startsWith('/') && !sourceUrl.startsWith('//'));
    if (!isSameOriginOrData) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';

    let settled = false;
    const finish = (result: ProfileColorPalette) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(fallbackPalette), 10000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 28;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(fallbackPalette);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const pixelData = ctx.getImageData(0, 0, size, size).data;
        const sampled = sampleDominantRgbFromPixelData(pixelData, size, size);
        if (!sampled) {
          finish(fallbackPalette);
          return;
        }
        const derived = deriveProfilePaletteFromRgb(sampled.r, sampled.g, sampled.b);
        imagePaletteCache.set(cleanUrl, derived);
        finish(derived);
      } catch {
        // Canvas tainted due to external CDN without CORS — rely on fallback coverColor palette
        finish(fallbackPalette);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(fallbackPalette);
    };

    img.src = sourceUrl;
  });
}

export function readActiveProfilePalette(): ProfileColorPalette {
  const fallback = deriveProfilePaletteFromHex('#1E628E');
  try {
    const raw = localStorage.getItem(ACTIVE_PROFILE_PALETTE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ProfileColorPalette>;
    if (
      parsed &&
      typeof parsed.topGlow === 'string' &&
      typeof parsed.midGlow === 'string' &&
      typeof parsed.bottomBg === 'string' &&
      typeof parsed.accentHex === 'string'
    ) {
      return {
        topGlow: parsed.topGlow,
        midGlow: parsed.midGlow,
        bottomBg: parsed.bottomBg,
        deepBg: typeof parsed.deepBg === 'string' ? parsed.deepBg : '#070B10',
        accentHex: parsed.accentHex,
        sourceHex: typeof parsed.sourceHex === 'string' ? parsed.sourceHex : parsed.accentHex,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

export function writeActiveProfilePalette(palette: ProfileColorPalette): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_PALETTE_STORAGE_KEY, JSON.stringify(palette));
  } catch {
    // Ignore storage write errors
  }
}

export function resolveProfileBackgroundState(params: {
  userBannerSetting?: string;
  externalBannerUrl?: string;
  topAnimeHeroUrl?: string;
  topAnimeBannerImage?: string;
  topAnimePosterUrl?: string;
  topAnimeCoverColor?: string;
  topAnimeAccent?: string;
}): {
  bannerPreset: BannerPresetDefinition | null;
  heroImageUrl: string | undefined;
  ambientBackdropUrl: string | undefined;
  initialPalette: ProfileColorPalette;
} {
  const {
    userBannerSetting,
    externalBannerUrl,
    topAnimeHeroUrl,
    topAnimeBannerImage,
    topAnimePosterUrl,
    topAnimeCoverColor,
    topAnimeAccent,
  } = params;

  if (isImageUrlBanner(userBannerSetting)) {
    const url = userBannerSetting!.trim();
    const fallbackPalette = deriveProfilePaletteFromHex(
      topAnimeCoverColor || topAnimeAccent
    );
    return {
      bannerPreset: null,
      heroImageUrl: url,
      ambientBackdropUrl: url,
      initialPalette: fallbackPalette,
    };
  }

  if (isBannerPresetId(userBannerSetting)) {
    const preset = BANNER_PRESETS[userBannerSetting];
    return {
      bannerPreset: preset,
      heroImageUrl: undefined,
      ambientBackdropUrl: undefined,
      initialPalette: deriveProfilePaletteFromHex(preset.dominantHex),
    };
  }

  const heroImageUrl =
    externalBannerUrl ||
    topAnimeHeroUrl ||
    topAnimeBannerImage ||
    topAnimePosterUrl;

  const ambientBackdropUrl =
    externalBannerUrl || topAnimeBannerImage || heroImageUrl;

  const initialPalette = deriveProfilePaletteFromHex(
    topAnimeCoverColor || topAnimeAccent
  );

  return {
    bannerPreset: null,
    heroImageUrl,
    ambientBackdropUrl,
    initialPalette,
  };
}
