import type { AnimeEntry, ArtTheme } from '../data/mockData';
import type { WatchHistoryRecord, WatchStatus } from './catalog';

export interface ContinueWatchingPageRow {
  key: string;
  animeId: string;
  title: string;
  subtitle: string;
  season: number;
  episodeNumber: number;
  isMovie: boolean;
  isHistoryRecord: boolean;
  resumeTime?: number;
  imageUrl?: string;
  artTheme: ArtTheme;
  anime?: AnimeEntry;
}

const DEFAULT_ART_THEME: ArtTheme = {
  from: '#111827',
  via: '#1F2937',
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

function getNextUnwatchedEpisode(
  anime: AnimeEntry | undefined,
  watchedEpisodes: Record<string, boolean>
): { season: number; episodeNumber: number } {
  if (!anime) return { season: 1, episodeNumber: 1 };
  const total = Math.max(1, Math.min(anime.totalEpisodes ?? 12, 24));
  let highestWatched = 0;
  for (let ep = 1; ep <= total; ep += 1) {
    if (watchedEpisodes[`${anime.id}:s1:e${ep}`]) {
      highestWatched = ep;
    }
  }
  if (highestWatched > 0 && highestWatched < total) {
    return { season: 1, episodeNumber: highestWatched + 1 };
  }
  return { season: 1, episodeNumber: 1 };
}

export function buildContinueWatchingListItems(params: {
  watchHistory: WatchHistoryRecord[];
  watchedEpisodes?: Record<string, boolean>;
  watchStatusMap?: Record<string, WatchStatus>;
  libraryIds: string[];
  catalogMap: Record<string, AnimeEntry>;
  trendingAnime: AnimeEntry[];
  limit?: number;
}): ContinueWatchingPageRow[] {
  const {
    watchHistory,
    watchedEpisodes = {},
    watchStatusMap = {},
    libraryIds,
    catalogMap,
    trendingAnime,
    limit = 20,
  } = params;

  const findAnime = (id: string): AnimeEntry | undefined =>
    catalogMap[id] || trendingAnime.find((a) => a.id === id);

  const rows: ContinueWatchingPageRow[] = [];
  const seenAnimeIds = new Set<string>();

  const sortedHistory = [...watchHistory].sort(
    (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
  );

  for (const rec of sortedHistory) {
    if (!rec.animeId || seenAnimeIds.has(rec.animeId)) continue;
    seenAnimeIds.add(rec.animeId);

    const anime = findAnime(rec.animeId);
    const isMovie = anime?.mediaFormat === 'MOVIE';
    const season = Math.max(1, Math.floor(rec.season || 1));
    const episodeNumber = Math.max(1, Math.floor(rec.episodeNumber ?? rec.episode ?? 1));
    const fallbackMins = anime?.episodeDurationMinutes ?? (isMovie ? 95 : 24);
    const durationSec =
      typeof rec.duration === 'number' && rec.duration > 0
        ? rec.duration
        : fallbackMins * 60;
    const currentSec =
      typeof rec.currentTime === 'number' && Number.isFinite(rec.currentTime)
        ? Math.max(0, rec.currentTime)
        : typeof rec.progress === 'number' && rec.progress > 0
          ? (rec.progress / 100) * durationSec
          : 0;

    const isStarted = currentSec >= 1 || rec.progress > 0;
    const remainingSec = Math.max(60, durationSec - currentSec);
    const remainingMinutes = Math.max(1, Math.round(remainingSec / 60));

    rows.push({
      key: `cw-hist-${rec.animeId}-${season}-${episodeNumber}`,
      animeId: rec.animeId,
      title: anime?.title || rec.title || `Anime #${rec.animeId}`,
      subtitle: formatContinueWatchingRowSubtitle({
        season,
        episodeNumber,
        isMovie,
        isStarted,
        remainingMinutes,
      }),
      season,
      episodeNumber,
      isMovie,
      isHistoryRecord: true,
      resumeTime: rec.currentTime,
      imageUrl:
        anime?.bannerImage ||
        anime?.heroUrl ||
        rec.heroUrl ||
        anime?.posterUrl ||
        rec.posterUrl,
      artTheme: anime?.artTheme ?? DEFAULT_ART_THEME,
      anime,
    });

    if (rows.length >= limit) return rows;
  }

  // Fill remaining queue cleanly with "Watching" status, saved Library, and trending Up Next titles
  const watchingIds = Object.entries(watchStatusMap)
    .filter(([, status]) => status === 'watching')
    .map(([id]) => id);

  const seedCandidates: AnimeEntry[] = [];
  for (const id of [...watchingIds, ...libraryIds]) {
    if (seenAnimeIds.has(id)) continue;
    const entry = findAnime(id);
    if (entry) {
      seenAnimeIds.add(id);
      seedCandidates.push(entry);
    }
  }
  for (const entry of trendingAnime) {
    if (!entry?.id || seenAnimeIds.has(entry.id)) continue;
    seenAnimeIds.add(entry.id);
    seedCandidates.push(entry);
  }

  for (const anime of seedCandidates) {
    if (rows.length >= limit) break;
    const isMovie = anime.mediaFormat === 'MOVIE';
    const nextPos = getNextUnwatchedEpisode(anime, watchedEpisodes);
    rows.push({
      key: `cw-next-${anime.id}`,
      animeId: anime.id,
      title: anime.title,
      subtitle: formatContinueWatchingRowSubtitle({
        season: nextPos.season,
        episodeNumber: nextPos.episodeNumber,
        isMovie,
        isStarted: false,
        remainingMinutes: anime.episodeDurationMinutes ?? (isMovie ? 95 : 24),
      }),
      season: nextPos.season,
      episodeNumber: nextPos.episodeNumber,
      isMovie,
      isHistoryRecord: false,
      imageUrl: anime.bannerImage || anime.heroUrl || anime.posterUrl,
      artTheme: anime.artTheme ?? DEFAULT_ART_THEME,
      anime,
    });
  }

  return rows;
}
