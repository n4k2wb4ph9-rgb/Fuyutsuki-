import type { AnimeEntry } from '../data/mockData';
import type { WatchHistoryRecord } from './catalog';

export type MediaShowcaseMode = 'series' | 'movies';

export const MEDIA_FILTER_GENRES = [
  'Featured',
  'Action',
  'Fantasy',
  'Drama',
  'Comedy',
  'Sci-Fi',
  'Romance',
  'Thriller',
  'Slice of Life',
] as const;

export interface MediaShowcaseModel {
  heroSlides: AnimeEntry[];
  top10: AnimeEntry[];
  forYou: AnimeEntry[];
  featuredRow: AnimeEntry[];
  justAdded: AnimeEntry[];
}

function dedupePool(entries: AnimeEntry[]): AnimeEntry[] {
  const seen = new Set<string>();
  const out: AnimeEntry[] = [];
  for (const item of entries) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export function buildMediaShowcaseModel({
  mode,
  primaryPool,
  trendingFallback,
  selectedGenre,
}: {
  mode: MediaShowcaseMode;
  primaryPool: AnimeEntry[];
  trendingFallback: AnimeEntry[];
  selectedGenre: string;
}): MediaShowcaseModel {
  const targetFormat = mode === 'movies' ? 'MOVIE' : 'TV';
  const primaryMatches = primaryPool.filter((a) =>
    mode === 'movies' ? a.mediaFormat === 'MOVIE' : a.mediaFormat !== 'MOVIE'
  );
  const fallbackMatches = trendingFallback.filter((a) =>
    mode === 'movies' ? a.mediaFormat === 'MOVIE' : a.mediaFormat !== 'MOVIE'
  );

  const combined = dedupePool([
    ...primaryMatches,
    ...fallbackMatches,
    ...(primaryPool.length > 0 ? primaryPool : []),
    ...trendingFallback,
  ]);

  const lowerGenre = selectedGenre.trim().toLowerCase();
  const filtered =
    !lowerGenre || lowerGenre === 'featured' || lowerGenre === 'all'
      ? combined
      : combined.filter(
          (a) =>
            a.genre?.toLowerCase() === lowerGenre ||
            a.genres?.some((g) => g.toLowerCase() === lowerGenre)
        );

  const pool = filtered.length > 0 ? filtered : combined;
  const formatSorted = [
    ...pool.filter((a) => a.mediaFormat === targetFormat),
    ...pool.filter((a) => a.mediaFormat !== targetFormat),
  ];

  const heroSlides = formatSorted.slice(0, 6);
  const top10 = formatSorted.slice(0, 10);
  const forYou = formatSorted.slice(2, 14);
  const featuredRow = [...formatSorted]
    .sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0))
    .slice(0, 12);
  const justAdded = [...formatSorted]
    .sort((a, b) => Number(b.releaseYear || 0) - Number(a.releaseYear || 0))
    .slice(0, 12);

  return {
    heroSlides,
    top10,
    forYou: forYou.length > 0 ? forYou : formatSorted.slice(0, 10),
    featuredRow,
    justAdded,
  };
}

export function formatMediaHeroMetaParts(
  anime: AnimeEntry,
  mode: MediaShowcaseMode
): {
  ratingLabel: string;
  secondaryLabel: string;
  genreLabel: string;
} {
  const ratingLabel = anime.rating || (mode === 'movies' ? 'PG-13' : 'TV-14');
  const secondaryLabel =
    mode === 'movies'
      ? anime.releaseYear || '2025'
      : anime.totalEpisodes
        ? `${anime.totalEpisodes} Episodes`
        : `${Math.max(1, anime.seasons?.length ?? 1)} Season`;
  const genreLabel = anime.genre || anime.genres?.[0] || 'Anime';
  return { ratingLabel, secondaryLabel, genreLabel };
}

export function formatMediaPrimaryCtaLabel(
  mode: MediaShowcaseMode,
  historyRecord?: WatchHistoryRecord
): string {
  if (historyRecord) {
    if (mode === 'movies') return 'Resume Movie';
    const ep = historyRecord.episodeNumber ?? historyRecord.episode ?? 1;
    return `Resume S${historyRecord.season || 1} E${ep}`;
  }
  return mode === 'movies' ? 'Play Movie' : 'Start Watching';
}

export function getMediaCardBadge(
  anime: AnimeEntry,
  mode: MediaShowcaseMode
): string | undefined {
  if (anime.status?.toUpperCase() === 'RELEASING') {
    return 'New Episodes';
  }
  const yr = Number(anime.releaseYear || 0);
  if (yr >= 2025) {
    return mode === 'movies' ? 'New Movie' : 'New';
  }
  return undefined;
}
