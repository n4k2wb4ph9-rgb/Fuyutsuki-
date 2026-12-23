import type { ExternalLinkItem } from '../types/anime';

export interface ProviderBadgeInfo {
  name: string;
  brandKey: 'crunchyroll' | 'netflix' | 'hidive' | 'disney' | 'amazon' | 'official';
  url?: string;
}

export function deriveAgeRatingLabel(rating?: string | null): string {
  const normalized = (rating ?? '').trim().toUpperCase();
  if (!normalized) return 'NR';
  if (normalized.includes('17') || normalized === 'R' || normalized === 'TV-MA' || normalized === 'NC-17') {
    return '17+';
  }
  if (normalized.includes('14') || normalized === 'TV-14') {
    return '14+';
  }
  if (normalized.includes('13') || normalized === 'PG-13') {
    return '13+';
  }
  if (normalized === 'TV-PG' || normalized === 'PG') {
    return '9+';
  }
  if (normalized === 'G' || normalized === 'TV-G' || normalized === 'TV-Y' || normalized === 'ALL') {
    return 'All';
  }
  return '13+';
}

export function deriveRatingBoxLabel(rating?: string | null): string {
  const trimmed = (rating ?? '').trim();
  if (!trimmed) return 'UNRATED';
  return trimmed.toUpperCase();
}

export function formatDetailGenreRow(
  mediaFormat?: string | null,
  genres?: string[] | null
): string {
  const isMovie = (mediaFormat ?? '').toUpperCase() === 'MOVIE';
  const kind = isMovie ? 'Movie' : 'Series';
  const cleanGenres = (genres ?? [])
    .map((g) => g.trim())
    .filter((g) => Boolean(g) && g.toLowerCase() !== 'anime' && g.toLowerCase() !== 'animation');

  const parts = [kind, 'Anime'];
  if (cleanGenres[0]) {
    parts.push(cleanGenres[0]);
  }
  return parts.join(' · ');
}

export function splitDetailTitle(
  title: string,
  fallbackSubtitle?: string,
  mediaFormat?: string | null
): { mainTitle: string; subtitle?: string } {
  const cleanTitle = title.trim();
  const colonIdx = cleanTitle.indexOf(':');
  if (colonIdx > 2 && colonIdx < cleanTitle.length - 2) {
    return {
      mainTitle: cleanTitle.slice(0, colonIdx).trim(),
      subtitle: cleanTitle.slice(colonIdx + 1).trim(),
    };
  }

  const movieSuffixMatch = /^(.*?)\s+(The Movie)$/i.exec(cleanTitle);
  if (movieSuffixMatch && movieSuffixMatch[1].trim().length > 2) {
    return {
      mainTitle: movieSuffixMatch[1].trim(),
      subtitle: 'The Movie',
    };
  }

  if (fallbackSubtitle?.trim()) {
    return {
      mainTitle: cleanTitle,
      subtitle: fallbackSubtitle.trim(),
    };
  }

  if ((mediaFormat ?? '').toUpperCase() === 'MOVIE') {
    return {
      mainTitle: cleanTitle,
      subtitle: 'The Movie',
    };
  }

  return {
    mainTitle: cleanTitle,
    subtitle: undefined,
  };
}

export function formatCondensedSynopsis(
  text: string,
  maxChars: number = 96
): { preview: string; isTruncated: boolean } {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return { preview: '', isTruncated: false };
  }
  if (clean.length <= maxChars) {
    return { preview: clean, isTruncated: false };
  }
  const sliced = clean.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > Math.floor(maxChars * 0.55) ? lastSpace : maxChars;
  return {
    preview: sliced.slice(0, cutoff).replace(/[,:;.\-–—\s]+$/, '').trim(),
    isTruncated: true,
  };
}

export function deriveProviderInfo(
  externalLinks?: ExternalLinkItem[] | null,
  studio?: string | null
): ProviderBadgeInfo {
  const links = Array.isArray(externalLinks) ? externalLinks : [];

  const crunchyroll = links.find(
    (l) =>
      l.site?.toLowerCase().includes('crunchyroll') ||
      l.url?.toLowerCase().includes('crunchyroll.com')
  );
  if (crunchyroll) {
    return { name: 'Crunchyroll', brandKey: 'crunchyroll', url: crunchyroll.url };
  }

  const netflix = links.find(
    (l) =>
      l.site?.toLowerCase().includes('netflix') ||
      l.url?.toLowerCase().includes('netflix.com')
  );
  if (netflix) {
    return { name: 'Netflix', brandKey: 'netflix', url: netflix.url };
  }

  const hidive = links.find(
    (l) =>
      l.site?.toLowerCase().includes('hidive') ||
      l.url?.toLowerCase().includes('hidive.com')
  );
  if (hidive) {
    return { name: 'HIDIVE', brandKey: 'hidive', url: hidive.url };
  }

  const disney = links.find(
    (l) =>
      l.site?.toLowerCase().includes('disney') ||
      l.url?.toLowerCase().includes('disneyplus.com')
  );
  if (disney) {
    return { name: 'Disney+', brandKey: 'disney', url: disney.url };
  }

  const amazon = links.find(
    (l) =>
      l.site?.toLowerCase().includes('amazon') ||
      l.site?.toLowerCase().includes('prime') ||
      l.url?.toLowerCase().includes('amazon.') ||
      l.url?.toLowerCase().includes('primevideo.')
  );
  if (amazon) {
    return { name: 'Prime Video', brandKey: 'amazon', url: amazon.url };
  }

  const official = links.find(
    (l) => l.site?.toLowerCase().includes('official') && l.url?.startsWith('http')
  );
  if (official) {
    return {
      name: studio?.trim() || 'Official Site',
      brandKey: 'crunchyroll',
      url: official.url,
    };
  }

  return {
    name: studio?.trim() || 'Anime Stream',
    brandKey: 'crunchyroll',
    url: undefined,
  };
}

export interface CommonSenseCardData {
  ageLabel: string;
  advisories: string[];
  summary: string;
  fullDetails: string;
}

export function deriveCommonSenseCardData(params: {
  rating?: string | null;
  genres?: string[] | null;
  contentAdvisories?: string[] | null;
}): CommonSenseCardData {
  const ageLabel = deriveAgeRatingLabel(params.rating);
  const cleanGenres = (params.genres ?? [])
    .map((g) => g.trim())
    .filter((g) => Boolean(g) && g.toLowerCase() !== 'anime');

  const rawAdvisories = (params.contentAdvisories ?? [])
    .map((a) => a.trim())
    .filter(Boolean);

  const lowerGenres = cleanGenres.map((g) => g.toLowerCase());
  const derived: string[] = [...rawAdvisories];

  if (derived.length === 0) {
    if (lowerGenres.some((g) => ['action', 'dark fantasy', 'mecha'].includes(g))) {
      derived.push('Animated violence');
    }
    if (lowerGenres.some((g) => ['drama', 'psychological', 'romance'].includes(g))) {
      derived.push('Emotional themes');
    }
    if (lowerGenres.some((g) => ['thriller', 'horror', 'mystery'].includes(g))) {
      derived.push('Suspense and peril');
    }
    if (lowerGenres.some((g) => ['comedy', 'slice of life'].includes(g))) {
      derived.push('Mild language');
    }
    if (derived.length === 0) {
      derived.push('Dramatic intensity', 'Mild language');
    }
  }

  const advisoryList = Array.from(new Set(derived)).slice(0, 4);
  const summary = `${advisoryList.join(', ')} in anime suited for ages ${ageLabel}.`;
  const genreText = cleanGenres.slice(0, 3).join(', ') || 'Anime';
  const fullDetails = `Rated ${ageLabel} (${deriveRatingBoxLabel(params.rating)}). Key content elements include ${advisoryList.join(', ').toLowerCase()}. Recommended for viewers comfortable with ${genreText.toLowerCase()} storytelling.`;

  return {
    ageLabel,
    advisories: advisoryList,
    summary,
    fullDetails,
  };
}

export interface TomatometerCardData {
  scorePercent: string;
  reviews: string;
  fresh: string;
  rotten: string;
  average: string;
}

export function deriveTomatometerCardData(params: {
  rottenTomatoes?: string | number | null;
}): TomatometerCardData {
  const score = String(params.rottenTomatoes ?? '').trim();
  const scorePercent = score
    ? (score.endsWith('%') ? score : `${score.replace(/\/$/, '')}%`)
    : '—';
  return { scorePercent, reviews: '—', fresh: '—', rotten: '—', average: '—' };
}

export interface ExternalRatingMetrics {
  imdb: string;
  tmdb: string;
  rottenTomatoes: string;
  mal: string;
  popcornmeter: string;
}

export function deriveExternalRatingMetrics(params: {
  ratings?: {
    imdb?: string;
    tmdb?: string;
    mal?: string;
    rottenTomatoes?: string;
    popcornmeter?: string;
  } | null;
  tmdbVoteAverage?: number | null;
}): ExternalRatingMetrics {
  const clean = (value?: string) => value?.trim() || '—';
  const tmdb = typeof params.tmdbVoteAverage === 'number' && Number.isFinite(params.tmdbVoteAverage)
    ? `${params.tmdbVoteAverage.toFixed(1)}/10`
    : clean(params.ratings?.tmdb);
  return {
    imdb: clean(params.ratings?.imdb),
    tmdb,
    rottenTomatoes: clean(params.ratings?.rottenTomatoes),
    mal: clean(params.ratings?.mal),
    popcornmeter: clean(params.ratings?.popcornmeter),
  };
}

export function buildAmbientBackdropGradient(fullPage: boolean): string {
  if (fullPage) {
    return 'linear-gradient(to bottom, rgba(0, 0, 0, 0.14) 0%, rgba(0, 0, 0, 0.28) 40%, rgba(0, 0, 0, 0.44) 75%, rgba(0, 0, 0, 0.54) 100%)';
  }
  return 'linear-gradient(to bottom, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0.12) 40%, rgba(0, 0, 0, 0.35) 65%, rgba(0, 0, 0, 0.75) 86%, #000000 100%)';
}

export function parseJikanScore(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return null;
  const score = (data as { score?: unknown }).score;
  if (typeof score !== 'number' || !Number.isFinite(score) || score <= 0 || score > 10) {
    return null;
  }
  return `${score.toFixed(1)}/10`;
}
