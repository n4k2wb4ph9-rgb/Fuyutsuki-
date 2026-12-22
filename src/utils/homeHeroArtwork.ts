/**
 * Home Hero Carousel ONLY — pick main-series clean clearlogo + high-res backdrop.
 * Do not use from DetailPage / season switcher / global TMDB cache.
 */

import type { AnimeEntry } from '../types/anime';

const SEQUEL_OR_SIDE_TITLE =
  /\b(late lady'?s treasure|the movie|movie|film|ova|special|recap|summary|picture drama|season\s*[2-9]|part\s*[2-9]|sequel|spin[- ]?off|side story)\b/i;

const PROMO_LOGO_HINTS =
  /character|promo|key[_-]?art|composite|badge|floral|subtitle|treasure|late[_-]?lady/i;

/** Prefer root TV series over movies, specials, and titled sequels/arcs. */
export function isMainSeriesHeroCandidate(anime: AnimeEntry): boolean {
  const format = String(anime.mediaFormat || anime.rawFormat || 'TV').toUpperCase();
  if (format === 'MOVIE' || format === 'SPECIAL' || format === 'OVA' || format === 'MUSIC') {
    return false;
  }
  const titleBlob = [
    anime.title,
    anime.englishTitle,
    anime.romajiTitle,
    anime.nativeTitle,
    anime.subtitle,
  ]
    .filter(Boolean)
    .join(' ');
  if (SEQUEL_OR_SIDE_TITLE.test(titleBlob)) {
    if (/\bseason\s*1\b/i.test(titleBlob) && !/\bseason\s*[2-9]\b/i.test(titleBlob)) {
      return true;
    }
    return false;
  }
  return true;
}

export function preferMainSeriesHeroItems(items: AnimeEntry[]): AnimeEntry[] {
  if (!items.length) return items;
  const main = items.filter(isMainSeriesHeroCandidate);
  const seen = new Set<string>();
  const deduped: AnimeEntry[] = [];
  for (const item of main.length > 0 ? main : items) {
    const key = normalizeSeriesKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  return deduped.length > 0 ? deduped : items;
}

function normalizeSeriesKey(anime: AnimeEntry): string {
  const raw = String(anime.englishTitle || anime.title || anime.romajiTitle || anime.id)
    .toLowerCase()
    .replace(/:\s*.+$/, '')
    .replace(/\b(season|part)\s*\d+\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
  return raw || String(anime.id);
}

/** Bump TMDB (and similar) paths to original / highest available size. */
export function toHighestResImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  let out = trimmed.replace(/\/t\/p\/(w\d+|h\d+|s\d+|original)\//i, '/t/p/original/');
  out = out.replace(/([?&])(w|width)=\d+/gi, '$1$2=9999');
  return out;
}

export function isLikelyPromoOrCompositeLogo(
  logoUrl: string,
  anime?: AnimeEntry | null
): boolean {
  if (!logoUrl) return true;
  const lower = logoUrl.toLowerCase();
  // Official TMDB logo assets are trusted clearlogos (Detail uses these).
  if (lower.includes('image.tmdb.org/t/p/') && !PROMO_LOGO_HINTS.test(lower)) {
    return false;
  }
  if (PROMO_LOGO_HINTS.test(lower)) return true;
  if (/\b(poster|keyvisual|key_visual|kv_|promo)\b/i.test(lower) && !/\blogo\b/i.test(lower)) {
    return true;
  }
  const titleBlob = [
    anime?.title,
    anime?.englishTitle,
    anime?.romajiTitle,
    anime?.subtitle,
  ]
    .filter(Boolean)
    .join(' ');
  if (/late lady/i.test(titleBlob) && /treasure/i.test(titleBlob)) return true;
  if (/late[_-]?lady|treasure/i.test(lower)) return true;
  return false;
}

export function pickHomeHeroLogoUrl(params: {
  tmdbLogo?: string | null;
  aioLogo?: string | null;
  posterUrl?: string | null;
  anime?: AnimeEntry | null;
}): string {
  const candidates = [params.tmdbLogo, params.aioLogo]
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter(Boolean)
    .map(toHighestResImageUrl);

  for (const url of candidates) {
    if (params.posterUrl && url === params.posterUrl.trim()) continue;
    if (isLikelyPromoOrCompositeLogo(url, params.anime)) continue;
    return url;
  }
  return '';
}

export function pickHomeHeroBackdropUrl(params: {
  /** Prefer the same TMDB poster the Detail page uses for its hero. */
  tmdbPoster?: string | null;
  tmdbHero?: string | null;
  anikuraBanner?: string | null;
  aioBackground?: string | null;
  bannerImage?: string | null;
  heroUrl?: string | null;
  posterUrl?: string | null;
}): string {
  const ordered = [
    params.tmdbPoster,
    params.tmdbHero,
    params.aioBackground,
    params.bannerImage,
    params.heroUrl,
    params.posterUrl,
    params.anikuraBanner,
  ];
  for (const raw of ordered) {
    const url = toHighestResImageUrl(raw);
    if (url) return url;
  }
  return '';
}

export function isLikelyPortraitPosterUrl(url?: string | null): boolean {
  if (!url) return false;
  return /poster|\/w\d{3,4}(?!0)/i.test(url) && !/back|banner|hero|still/i.test(url);
}
