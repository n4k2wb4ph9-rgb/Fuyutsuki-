import type { AnimeEntry } from '../types/anime';
import type { WatchHistoryRecord } from './catalog';
import { deriveRatingBoxLabel, formatDetailGenreRow } from './detailFormatters';

export interface HomeCarouselCollections {
  top10: AnimeEntry[];
  tvShows: AnimeEntry[];
  movies: AnimeEntry[];
  animeAll: AnimeEntry[];
  comedySpotlights: AnimeEntry[];
  fantasy: AnimeEntry[];
  action: AnimeEntry[];
  comedy: AnimeEntry[];
  drama: AnimeEntry[];
  sciFi: AnimeEntry[];
}

export interface SpotlightCardMeta {
  kicker: string;
  metaLine: string;
  callout: string;
}

export const HOME_HERO_ROTATION_INTERVAL_MS = 5_000;
export const HOME_HERO_FEED_REFRESH_INTERVAL_MS = 5 * 60_000;

/** Build the featured deck only from the current live AniList feed. */
export function buildAniListHeroDeck(items: AnimeEntry[], limit = 8): AnimeEntry[] {
  const unique = dedupeById(items ?? []);
  const hasArt = (value?: string | null) => Boolean(value?.trim());
  const withBanner = unique.filter((item) => hasArt(item.bannerImage));
  const withHero = unique.filter((item) => !hasArt(item.bannerImage) && hasArt(item.heroUrl));
  const withPoster = unique.filter(
    (item) => !hasArt(item.bannerImage) && !hasArt(item.heroUrl) && hasArt(item.posterUrl)
  );
  const withoutArt = unique.filter(
    (item) => !hasArt(item.bannerImage) && !hasArt(item.heroUrl) && !hasArt(item.posterUrl)
  );
  return [...withBanner, ...withHero, ...withPoster, ...withoutArt]
    .slice(0, Math.max(0, Math.floor(limit)));
}

function dedupeById(items: AnimeEntry[]): AnimeEntry[] {
  const seen = new Set<string>();
  const result: AnimeEntry[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

function filterByGenre(pool: AnimeEntry[], genre: string, limit: number = 12): AnimeEntry[] {
  const target = genre.trim().toLowerCase();
  const matched = pool.filter(
    (item) =>
      item.genres?.some((g) => g.trim().toLowerCase() === target) ||
      item.genre?.trim().toLowerCase() === target
  );
  return dedupeById(matched).slice(0, limit);
}

export function buildHomeCarouselCollections(params: {
  trending: AnimeEntry[];
  moviesPool?: AnimeEntry[];
  simulcastsPool?: AnimeEntry[];
  genrePools?: Record<string, AnimeEntry[]>;
}): HomeCarouselCollections {
  const trending = dedupeById(params.trending ?? []);
  const moviesPool = dedupeById(params.moviesPool ?? []);
  const simulcastsPool = dedupeById(params.simulcastsPool ?? []);
  const genrePools = params.genrePools ?? {};

  const allMerged = dedupeById([
    ...trending,
    ...simulcastsPool,
    ...moviesPool,
    ...Object.values(genrePools).flat(),
  ]);

  const top10Source = dedupeById([
    ...trending.filter((a) => a.mediaFormat !== 'MOVIE'),
    ...trending,
    ...allMerged,
  ]);
  const top10 = top10Source.slice(0, 10);

  const tvShows = dedupeById([
    ...simulcastsPool.filter((a) => a.mediaFormat !== 'MOVIE'),
    ...trending.filter((a) => a.mediaFormat !== 'MOVIE'),
    ...allMerged.filter((a) => a.mediaFormat !== 'MOVIE'),
  ]).slice(0, 14);

  const movies = dedupeById([
    ...moviesPool,
    ...allMerged.filter((a) => a.mediaFormat === 'MOVIE'),
  ]).slice(0, 14);

  const animeAll = dedupeById([
    ...trending.slice(4),
    ...simulcastsPool,
    ...allMerged,
  ]).slice(0, 14);

  const comedyMerged = dedupeById([
    ...(genrePools.Comedy ?? []),
    ...filterByGenre(allMerged, 'Comedy', 16),
  ]);
  const comedySpotlights = comedyMerged
    .slice(0, 8);
  const comedy = comedyMerged.slice(0, 14);

  const fantasy = dedupeById([
    ...(genrePools.Fantasy ?? []),
    ...filterByGenre(allMerged, 'Fantasy', 16),
  ]).slice(0, 14);

  const action = dedupeById([
    ...(genrePools.Action ?? []),
    ...filterByGenre(allMerged, 'Action', 16),
  ]).slice(0, 14);

  const drama = dedupeById([
    ...(genrePools.Drama ?? []),
    ...filterByGenre(allMerged, 'Drama', 16),
  ]).slice(0, 14);

  const sciFi = dedupeById([
    ...(genrePools['Sci-Fi'] ?? []),
    ...filterByGenre(allMerged, 'Sci-Fi', 16),
  ]).slice(0, 14);

  return {
    top10,
    tvShows,
    movies,
    animeAll,
    comedySpotlights,
    fantasy,
    action,
    comedy,
    drama,
    sciFi,
  };
}

export function formatHomeHeroMeta(anime: Pick<AnimeEntry, 'mediaFormat' | 'genres' | 'rating'>): {
  genreLine: string;
  ratingLabel: string;
} {
  return {
    genreLine: formatDetailGenreRow(anime.mediaFormat, anime.genres),
    ratingLabel: deriveRatingBoxLabel(anime.rating),
  };
}

export function deriveSpotlightCallout(
  anime: Pick<AnimeEntry, 'mediaFormat' | 'genres' | 'status' | 'averageScore'>,
  index: number,
  categoryLabel: string = 'Comedy'
): SpotlightCardMeta {
  const isMovie = anime.mediaFormat === 'MOVIE';
  const isAiring = (anime.status ?? '').toUpperCase() === 'RELEASING';
  const cleanGenres = (anime.genres ?? [])
    .map((g) => g.trim())
    .filter((g) => Boolean(g) && g.toLowerCase() !== 'anime' && g.toLowerCase() !== 'animation')
    .slice(0, 2);

  const kind = isMovie ? 'Movie' : 'TV Show';
  const metaLine = [kind, ...cleanGenres].join(' · ');

  let kicker = isMovie ? 'Featured Film' : 'Featured Series';
  if (isAiring) {
    kicker = 'New Season';
  } else if (typeof anime.averageScore === 'number' && anime.averageScore >= 85) {
    kicker = 'Fan Favorite';
  } else if (index === 0) {
    kicker = 'New Episodes';
  }

  let callout = `#${index + 1} ${categoryLabel} Anime`;
  if (index >= 3 && typeof anime.averageScore === 'number') {
    callout = `${anime.averageScore}% Viewer Score`;
  }

  return {
    kicker,
    metaLine: metaLine || `${kind} · Anime`,
    callout,
  };
}

export function formatContinueCardEpisodeLabel(
  record: Pick<WatchHistoryRecord, 'season' | 'episodeNumber' | 'episode' | 'duration' | 'currentTime'>,
  fallbackDurationMinutes: number = 24
): string {
  const season = Math.max(1, Math.floor(record.season || 1));
  const episode = Math.max(1, Math.floor(record.episodeNumber ?? record.episode ?? 1));

  if (
    typeof record.duration === 'number' &&
    Number.isFinite(record.duration) &&
    record.duration > 0
  ) {
    const remainingSec =
      typeof record.currentTime === 'number' && Number.isFinite(record.currentTime)
        ? Math.max(60, record.duration - record.currentTime)
        : record.duration;
    const mins = Math.max(1, Math.round(remainingSec / 60));
    return `S${season}, E${episode} · ${mins}m`;
  }

  const safeFallback = Math.max(1, Math.round(fallbackDurationMinutes || 24));
  return `S${season}, E${episode} · ${safeFallback}m`;
}
