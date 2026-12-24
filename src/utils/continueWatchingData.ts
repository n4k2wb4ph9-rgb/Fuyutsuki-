import type { AnimeEntry, ArtTheme } from '../types/anime';
import {
  removeAnimeFromWatchHistory,
  type WatchHistoryRecord,
  type WatchStatus,
} from './catalog';

export interface ContinueWatchingCardItem {
  key: string;
  animeId: string;
  season: number;
  episodeNumber: number;
  isMovie: boolean;
  totalEpisodes?: number;
  title: string;
  label: string;
  progressPct: number;
  resumeTime?: number;
  durationSeconds: number;
  backdropUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  artTheme: ArtTheme;
  watchedAt: number;
  anime?: AnimeEntry;
}

export interface ContinueWatchingPageRow {
  key: string;
  animeId: string;
  title: string;
  subtitle: string;
  label: string;
  season: number;
  episodeNumber: number;
  isMovie: boolean;
  isHistoryRecord: boolean;
  progressPct: number;
  resumeTime?: number;
  durationSeconds: number;
  totalEpisodes?: number;
  imageUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  artTheme: ArtTheme;
  watchedAt: number;
  anime?: AnimeEntry;
}

const DEFAULT_ART_THEME: ArtTheme = {
  from: '#09090B',
  via: '#141417',
  to: '#000000',
  accent: '#0A84FF',
  motif: 'aurora',
};

export function formatRemainingUpperLabel(remainingMinutes: number): string {
  const safeMins = Math.max(1, Math.round(remainingMinutes));
  if (safeMins >= 60) {
    const hours = Math.floor(safeMins / 60);
    const mins = safeMins % 60;
    return mins > 0 ? `${hours}H ${mins}M LEFT` : `${hours}H LEFT`;
  }
  return `${safeMins}M LEFT`;
}

export function formatContinueWatchingRowSubtitle(params: {
  season: number;
  episodeNumber: number;
  isMovie: boolean;
  isStarted: boolean;
  remainingMinutes: number;
}): string {
  const safeSeason = Math.max(1, Math.floor(params.season || 1));
  const safeEpisode = Math.max(1, Math.floor(params.episodeNumber || 1));

  if (params.isStarted) {
    const timePart = formatRemainingUpperLabel(params.remainingMinutes);
    if (params.isMovie) {
      return `CONTINUE · ${timePart}`;
    }
    return `CONTINUE · S${safeSeason}, E${safeEpisode} · ${timePart}`;
  }

  if (params.isMovie) {
    return 'NEXT · MOVIE';
  }
  return `NEXT · S${safeSeason}, E${safeEpisode}`;
}

export function formatContinueTimeLeft(remainingSeconds: number): string {
  if (!Number.isFinite(remainingSeconds) || remainingSeconds < 0) {
    return '24m';
  }
  if (remainingSeconds < 60) {
    return '<1m';
  }
  const totalMins = Math.max(1, Math.round(remainingSeconds / 60));
  if (totalMins >= 60) {
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${totalMins}m`;
}

export function formatContinueCardLabel(params: {
  season: number;
  episodeNumber: number;
  isMovie: boolean;
  remainingSeconds: number;
}): string {
  const safeSeason = Math.max(1, Math.floor(params.season || 1));
  const safeEpisode = Math.max(1, Math.floor(params.episodeNumber || 1));
  const timeLeft = formatContinueTimeLeft(params.remainingSeconds);
  if (params.isMovie) {
    return `Film · ${timeLeft}`;
  }
  return `S${safeSeason}, E${safeEpisode} · ${timeLeft}`;
}

function resolveSeasonTotalEpisodes(
  anime: AnimeEntry | undefined,
  seasonNumber: number,
  recordTotalEpisodes?: number
): number | undefined {
  const seasonEntry = anime?.seasons?.find((s) => s.seasonNumber === seasonNumber);
  if (seasonEntry) {
    if (
      typeof seasonEntry.episodeCount === 'number' &&
      Number.isFinite(seasonEntry.episodeCount) &&
      seasonEntry.episodeCount > 0
    ) {
      return Math.floor(seasonEntry.episodeCount);
    }
    if (Array.isArray(seasonEntry.episodes) && seasonEntry.episodes.length > 0) {
      return seasonEntry.episodes.length;
    }
  }
  if (
    seasonNumber === 1 &&
    typeof anime?.totalEpisodes === 'number' &&
    Number.isFinite(anime.totalEpisodes) &&
    anime.totalEpisodes > 0
  ) {
    return Math.floor(anime.totalEpisodes);
  }
  if (
    typeof recordTotalEpisodes === 'number' &&
    Number.isFinite(recordTotalEpisodes) &&
    recordTotalEpisodes > 0
  ) {
    return Math.floor(recordTotalEpisodes);
  }
  return undefined;
}

function hasNextNumberedSeason(anime: AnimeEntry | undefined, currentSeason: number): boolean {
  if (!anime?.seasons?.length) return false;
  return anime.seasons.some(
    (s) =>
      s.seasonNumber === currentSeason + 1 &&
      ((typeof s.episodeCount === 'number' && s.episodeCount > 0) ||
        (Array.isArray(s.episodes) && s.episodes.length > 0))
  );
}

export function deriveContinueWatchingItems(params: {
  watchHistory: WatchHistoryRecord[];
  watchedEpisodes?: Record<string, boolean>;
  catalogMap: Record<string, AnimeEntry>;
  trendingAnime?: AnimeEntry[];
  limit?: number;
}): ContinueWatchingCardItem[] {
  const {
    watchHistory,
    catalogMap,
    trendingAnime = [],
    limit = 24,
  } = params;

  if (!Array.isArray(watchHistory) || watchHistory.length === 0 || limit <= 0) {
    return [];
  }

  const findAnime = (id: string): AnimeEntry | undefined =>
    catalogMap[id] || trendingAnime.find((a) => a.id === id);

  const sortedHistory = [...watchHistory].sort(
    (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
  );

  const seenAnimeIds = new Set<string>();
  const items: ContinueWatchingCardItem[] = [];

  for (const rec of sortedHistory) {
    if (!rec.animeId || seenAnimeIds.has(rec.animeId)) continue;
    // Keep only the newest record per animeId so older episodes never resurface.
    seenAnimeIds.add(rec.animeId);

    const anime = findAnime(rec.animeId);
    const isMovie =
      rec.isMovie ??
      (anime?.mediaFormat === 'MOVIE' ||
        anime?.rawFormat?.toUpperCase() === 'MOVIE');

    const initialSeason = Math.max(1, Math.floor(rec.season || 1));
    const initialEpisode = Math.max(
      1,
      Math.floor(rec.episodeNumber ?? rec.episode ?? 1)
    );
    const defaultMins =
      anime?.episodeDurationMinutes && anime.episodeDurationMinutes > 0
        ? anime.episodeDurationMinutes
        : isMovie
          ? 95
          : 24;
    const durationSeconds =
      typeof rec.duration === 'number' && rec.duration > 0
        ? rec.duration
        : defaultMins * 60;

    const currentSec =
      typeof rec.currentTime === 'number' && Number.isFinite(rec.currentTime)
        ? Math.max(0, rec.currentTime)
        : typeof rec.progress === 'number' && rec.progress > 0
          ? (rec.progress / 100) * durationSeconds
          : 0;

    const rawRatioPct =
      durationSeconds > 0
        ? (currentSec / durationSeconds) * 100
        : typeof rec.progress === 'number'
          ? rec.progress
          : 0;

    // Rule 1: Exclude episodes watched < 30s and <= 5% unless explicitly exited or auto-advanced.
    if (
      !rec.autoAdvanced &&
      !rec.explicitExit &&
      currentSec < 30 &&
      rawRatioPct <= 5
    ) {
      continue;
    }

    const remainingBeforeAdvance = Math.max(0, durationSeconds - currentSec);
    const isNearEnd =
      !rec.autoAdvanced &&
      ((durationSeconds > 60 && remainingBeforeAdvance <= 60 && currentSec > 0) ||
        (durationSeconds > 0 && currentSec >= durationSeconds - 2 && currentSec > 0) ||
        (currentSec === 0 && rawRatioPct >= 99));

    const seasonTotalEps = resolveSeasonTotalEpisodes(
      anime,
      initialSeason,
      rec.totalEpisodes
    );

    let outSeason = initialSeason;
    let outEpisode = initialEpisode;
    let outCurrentSec = currentSec;
    let outDurationSec = durationSeconds;
    let outTotalEps = seasonTotalEps;

    if (isNearEnd) {
      if (isMovie) {
        // Movie watched into its last 60s -> finished, remove from Continue Watching.
        continue;
      }

      const isFinalOfSeason =
        typeof seasonTotalEps === 'number' &&
        seasonTotalEps > 0 &&
        initialEpisode >= seasonTotalEps;

      if (isFinalOfSeason) {
        if (hasNextNumberedSeason(anime, initialSeason)) {
          outSeason = initialSeason + 1;
          outEpisode = 1;
          outCurrentSec = 0;
          outDurationSec = defaultMins * 60;
          outTotalEps = resolveSeasonTotalEpisodes(anime, outSeason);
        } else {
          // Final episode of season/series in last 60s -> finished, remove.
          continue;
        }
      } else {
        outEpisode = initialEpisode + 1;
        outCurrentSec = 0;
        outDurationSec = defaultMins * 60;
      }
    } else if (
      rec.autoAdvanced &&
      typeof seasonTotalEps === 'number' &&
      seasonTotalEps > 0 &&
      initialEpisode > seasonTotalEps
    ) {
      // Guard if full episode count resolved later and revealed there is no next episode.
      continue;
    }

    const outProgressPct =
      outCurrentSec > 0 && outDurationSec > 0
        ? Math.min(100, Math.max(0, (outCurrentSec / outDurationSec) * 100))
        : 0;
    const outRemainingSec = Math.max(0, outDurationSec - outCurrentSec);
    const resumeTime =
      outCurrentSec >= 1 && outCurrentSec < outDurationSec - 2
        ? outCurrentSec
        : undefined;

    const seasonObj = anime?.seasons?.find((s) => s.seasonNumber === outSeason);
    const backdropUrl =
      anime?.heroUrl ||
      anime?.bannerImage ||
      anime?.anikuraBanner ||
      anime?.heroImageUrl ||
      rec.heroUrl ||
      anime?.posterUrl ||
      rec.posterUrl;
    const posterUrl = anime?.posterUrl || rec.posterUrl;
    const logoUrl = seasonObj?.logoUrl || anime?.logoUrl || rec.logoUrl;
    const displayTitle = anime?.title || rec.title || `Anime #${rec.animeId}`;

    items.push({
      key: `cw-${rec.animeId}-s${outSeason}-e${outEpisode}`,
      animeId: rec.animeId,
      season: outSeason,
      episodeNumber: outEpisode,
      isMovie,
      totalEpisodes: outTotalEps,
      title: displayTitle,
      label: formatContinueCardLabel({
        season: outSeason,
        episodeNumber: outEpisode,
        isMovie,
        remainingSeconds: outRemainingSec,
      }),
      progressPct: outProgressPct,
      resumeTime,
      durationSeconds: outDurationSec,
      backdropUrl,
      posterUrl,
      logoUrl,
      artTheme: anime?.artTheme ?? DEFAULT_ART_THEME,
      watchedAt: rec.watchedAt,
      anime,
    });

    if (items.length >= limit) break;
  }

  return items;
}

export function advanceOrCompleteWatchHistory(params: {
  history: WatchHistoryRecord[];
  animeId: string;
  season: number;
  episodeNumber: number;
  totalEpisodes?: number;
  isMovie?: boolean;
  durationSeconds?: number;
  title?: string;
  heroUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  hasNextSeason?: boolean;
  now?: number;
}): { nextHistory: WatchHistoryRecord[]; completed: boolean; nextEpisode?: number; nextSeason?: number } {
  const {
    history,
    animeId,
    season,
    episodeNumber,
    totalEpisodes,
    isMovie = false,
    durationSeconds,
    title,
    heroUrl,
    posterUrl,
    logoUrl,
    hasNextSeason = false,
    now = Date.now(),
  } = params;

  const cleaned = removeAnimeFromWatchHistory(history, animeId);
  const existing = history.find((item) => item.animeId === animeId);
  const safeSeason = Math.max(1, Math.floor(season || 1));
  const safeEp = Math.max(1, Math.floor(episodeNumber || 1));

  if (isMovie) {
    return { nextHistory: cleaned, completed: true };
  }

  const isFinalEp =
    typeof totalEpisodes === 'number' &&
    totalEpisodes > 0 &&
    safeEp >= totalEpisodes;

  if (isFinalEp && !hasNextSeason) {
    return { nextHistory: cleaned, completed: true };
  }

  const targetSeason = isFinalEp && hasNextSeason ? safeSeason + 1 : safeSeason;
  const targetEpisode = isFinalEp && hasNextSeason ? 1 : safeEp + 1;
  const targetDuration =
    typeof durationSeconds === 'number' && durationSeconds > 60
      ? durationSeconds
      : existing?.duration && existing.duration > 60
        ? existing.duration
        : 24 * 60;

  const nextEntry: WatchHistoryRecord = {
    animeId,
    season: targetSeason,
    episode: targetEpisode,
    episodeNumber: targetEpisode,
    episodeTitle: `Episode ${targetEpisode}`,
    currentTime: 0,
    duration: targetDuration,
    progress: 0,
    watchedAt: now,
    autoAdvanced: true,
    isMovie: false,
    ...(typeof totalEpisodes === 'number' && totalEpisodes > 0 && targetSeason === safeSeason
      ? { totalEpisodes }
      : {}),
    ...(title || existing?.title ? { title: title || existing?.title } : {}),
    ...(heroUrl || existing?.heroUrl ? { heroUrl: heroUrl || existing?.heroUrl } : {}),
    ...(posterUrl || existing?.posterUrl ? { posterUrl: posterUrl || existing?.posterUrl } : {}),
    ...(logoUrl || existing?.logoUrl ? { logoUrl: logoUrl || existing?.logoUrl } : {}),
  };

  return {
    nextHistory: [nextEntry, ...cleaned],
    completed: false,
    nextSeason: targetSeason,
    nextEpisode: targetEpisode,
  };
}

export function buildContinueWatchingListItems(params: {
  watchHistory: WatchHistoryRecord[];
  watchedEpisodes?: Record<string, boolean>;
  watchStatusMap?: Record<string, WatchStatus>;
  libraryIds?: string[];
  catalogMap: Record<string, AnimeEntry>;
  trendingAnime?: AnimeEntry[];
  limit?: number;
}): ContinueWatchingPageRow[] {
  const cards = deriveContinueWatchingItems({
    watchHistory: params.watchHistory,
    watchedEpisodes: params.watchedEpisodes,
    catalogMap: params.catalogMap,
    trendingAnime: params.trendingAnime,
    limit: params.limit ?? 24,
  });

  return cards.map((card) => ({
    key: card.key,
    animeId: card.animeId,
    title: card.title,
    subtitle: card.label,
    label: card.label,
    season: card.season,
    episodeNumber: card.episodeNumber,
    isMovie: card.isMovie,
    isHistoryRecord: true,
    progressPct: card.progressPct,
    resumeTime: card.resumeTime,
    durationSeconds: card.durationSeconds,
    totalEpisodes: card.totalEpisodes,
    imageUrl: card.backdropUrl,
    posterUrl: card.posterUrl,
    logoUrl: card.logoUrl,
    artTheme: card.artTheme,
    watchedAt: card.watchedAt,
    anime: card.anime,
  }));
}
