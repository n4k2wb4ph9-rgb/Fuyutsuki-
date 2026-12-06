export interface SearchableAnime {
  id: string;
  title: string;
  genre: string;
  genres: string[];
  studio: string;
  castNames: string[];
  releaseYear: string;
}

export interface DerivedRatings {
  mal: number;
  imdb: string;
  rottenTomatoes: number;
  metacritic: number;
}

export function filterAnimeCatalog<T extends SearchableAnime>(
  items: T[],
  query: string,
  selectedGenre: string = 'All'
): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedGenre = selectedGenre.trim().toLowerCase();

  return items.filter((item) => {
    const matchesGenre =
      normalizedGenre === '' ||
      normalizedGenre === 'all' ||
      item.genres.some((g) => g.toLowerCase() === normalizedGenre) ||
      item.genre.toLowerCase() === normalizedGenre;

    if (!matchesGenre) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      item.title,
      item.genre,
      ...item.genres,
      item.studio,
      ...item.castNames,
      item.releaseYear,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function toggleLibraryId(libraryIds: string[], animeId: string): string[] {
  if (libraryIds.includes(animeId)) {
    return libraryIds.filter((id) => id !== animeId);
  }
  return [animeId, ...libraryIds];
}

export function formatEpisodeMeta(
  season: number,
  episode: number,
  minutesRemaining: number
): string {
  const safeSeason = Math.max(1, Math.floor(season));
  const safeEpisode = Math.max(1, Math.floor(episode));
  const safeMinutes = Math.max(1, Math.floor(minutesRemaining));
  return `S${safeSeason}, E${safeEpisode} • ${safeMinutes}m`;
}

export function getNextHeroIndex(
  current: number,
  total: number,
  direction: 'next' | 'prev'
): number {
  if (total <= 0) {
    return 0;
  }
  if (direction === 'next') {
    return (current + 1) % total;
  }
  return (current - 1 + total) % total;
}

export function filterHeroBannerItems<T extends { bannerImage?: string | null }>(
  items: T[],
  limit: number = 5
): T[] {
  if (!Array.isArray(items) || limit <= 0) {
    return [];
  }
  return items
    .filter(
      (item) =>
        typeof item?.bannerImage === 'string' &&
        item.bannerImage.trim().length > 0
    )
    .slice(0, limit);
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function stripHtmlTags(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function deriveRatingsFromScore(averageScore?: number | null): DerivedRatings {
  const base =
    typeof averageScore === 'number' && Number.isFinite(averageScore)
      ? Math.min(99, Math.max(30, Math.round(averageScore)))
      : 82;

  const imdb = (base / 10).toFixed(1);
  const rottenTomatoes = Math.min(99, Math.max(40, base + 6));
  const metacritic = Math.min(99, Math.max(40, base + 3));

  return {
    mal: base,
    imdb,
    rottenTomatoes,
    metacritic,
  };
}

export function splitTitleAndSubtitle(
  title: string,
  fallbackSubtitle?: string
): { mainTitle: string; subtitle?: string } {
  const colonIdx = title.indexOf(':');
  if (colonIdx > 2 && colonIdx < title.length - 2) {
    return {
      mainTitle: title.slice(0, colonIdx).trim(),
      subtitle: title.slice(colonIdx + 1).trim(),
    };
  }
  return {
    mainTitle: title,
    subtitle: fallbackSubtitle?.trim() || undefined,
  };
}

export function formatRuntimeLabel(duration?: string | number | null): string {
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
    const mins = Math.round(duration);
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    return `${mins}m`;
  }
  if (typeof duration === 'string') {
    const match = duration.trim().match(/^(\d+)m$/i);
    if (match) {
      return formatRuntimeLabel(Number(match[1]));
    }
    if (duration.trim().length > 0) {
      return duration.trim();
    }
  }
  return '24m';
}

export function formatAppleInformationRuntime(
  duration?: string | number | null
): string {
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
    const mins = Math.round(duration);
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
    }
    return `${mins} min`;
  }
  if (typeof duration === 'string') {
    const trimmed = duration.trim();
    const minMatch = trimmed.match(/^(\d+)\s*m(?:in)?$/i);
    if (minMatch) {
      return formatAppleInformationRuntime(Number(minMatch[1]));
    }
    const hmMatch = trimmed.match(/^(\d+)\s*h\s*(?:(\d+)\s*m)?$/i);
    if (hmMatch) {
      const hours = Number(hmMatch[1]);
      const mins = hmMatch[2] ? Number(hmMatch[2]) : 0;
      return formatAppleInformationRuntime(hours * 60 + mins);
    }
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return '24 min';
}

export interface AniZipMappingPayload {
  logo?: string | null;
  images?: Array<{
    coverType?: string | null;
    url?: string | null;
  }> | null;
  titles?: {
    ja?: string | null;
  } | null;
}

export function extractAniZipLogoAndSubtitle(
  payload?: AniZipMappingPayload | null
): { logoUrl: string; japaneseTitle?: string } {
  if (!payload || typeof payload !== 'object') {
    return { logoUrl: '' };
  }

  const directLogo =
    typeof payload.logo === 'string' ? payload.logo.trim() : '';

  const imageLogo =
    Array.isArray(payload.images)
      ? payload.images.find((img) => {
          const type = img?.coverType?.toLowerCase().trim();
          return (
            (type === 'clearlogo' || type === 'logo') &&
            typeof img?.url === 'string' &&
            img.url.trim().length > 0
          );
        })?.url?.trim() ?? ''
      : '';

  const japaneseTitle =
    typeof payload.titles?.ja === 'string' && payload.titles.ja.trim().length > 0
      ? payload.titles.ja.trim()
      : undefined;

  return {
    logoUrl: directLogo || imageLogo,
    japaneseTitle,
  };
}

export interface TvdbMappingEntry {
  tvdbId?: string;
  movieId?: string;
}

export function parseAniListToTvdbCsv(
  csvText: string
): Record<string, TvdbMappingEntry> {
  const map: Record<string, TvdbMappingEntry> = {};
  if (!csvText || typeof csvText !== 'string') {
    return map;
  }

  const lines = csvText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Handle noggl/AniListToTVDB semicolon format: title;anilist_id;{'tv': 96737};season
    const semicolonMatch = line.match(/;(\d+);(\{[^}]*\});?/);
    if (semicolonMatch) {
      const anilistId = semicolonMatch[1];
      const dictStr = semicolonMatch[2];
      const tvMatch = dictStr.match(/'tv'\s*:\s*(\d+)/i);
      const movieMatch = dictStr.match(/'movie'\s*:\s*\[?\s*(\d+)/i);
      if (tvMatch) {
        map[anilistId] = { tvdbId: tvMatch[1] };
      } else if (movieMatch) {
        map[anilistId] = { movieId: movieMatch[1] };
      }
      continue;
    }

    // Fallback for standard comma-separated "anilist_id,tvdb_id"
    const commaParts = line.split(',').map((p) => p.trim());
    if (
      commaParts.length >= 2 &&
      /^\d+$/.test(commaParts[0]) &&
      /^\d+$/.test(commaParts[1])
    ) {
      map[commaParts[0]] = { tvdbId: commaParts[1] };
    }
  }

  return map;
}

export interface FanartLogoItem {
  url?: string | null;
  lang?: string | null;
}

export interface FanartResponsePayload {
  clearlogo?: FanartLogoItem[] | null;
  hdtvlogo?: FanartLogoItem[] | null;
  hdmovielogo?: FanartLogoItem[] | null;
  movielogo?: FanartLogoItem[] | null;
}

function pickLogoFromList(items?: FanartLogoItem[] | null): string {
  if (!Array.isArray(items) || items.length === 0) {
    return '';
  }
  const enMatch = items.find(
    (item) =>
      item?.lang?.toLowerCase() === 'en' &&
      typeof item?.url === 'string' &&
      item.url.trim().length > 0
  );
  if (enMatch?.url) {
    return enMatch.url.trim();
  }
  const firstValid = items.find(
    (item) => typeof item?.url === 'string' && item.url.trim().length > 0
  );
  return firstValid?.url?.trim() ?? '';
}

export function extractFanartLogoUrl(
  payload?: FanartResponsePayload | null
): string {
  if (!payload || typeof payload !== 'object') {
    return '';
  }

  return (
    pickLogoFromList(payload.clearlogo) ||
    pickLogoFromList(payload.hdtvlogo) ||
    pickLogoFromList(payload.hdmovielogo) ||
    pickLogoFromList(payload.movielogo) ||
    ''
  );
}

export function formatSeasonYear(
  season?: string | null,
  releaseYear?: string | number | null
): string {
  const cleanYear = releaseYear ? String(releaseYear).trim() : '';
  const cleanSeason = season
    ? season.trim().charAt(0).toUpperCase() + season.trim().slice(1).toLowerCase()
    : '';
  if (cleanSeason && cleanYear) {
    return `${cleanSeason} ${cleanYear}`;
  }
  return cleanYear || cleanSeason || '2025';
}

export function formatAniListSource(source?: string | null): string {
  if (!source) return 'Manga';
  const map: Record<string, string> = {
    MANGA: 'Manga',
    LIGHT_NOVEL: 'Light Novel',
    WEB_NOVEL: 'Web Novel',
    ORIGINAL: 'Original',
    VIDEO_GAME: 'Video Game',
    VISUAL_NOVEL: 'Visual Novel',
    NOVEL: 'Novel',
    ANIME: 'Anime',
    OTHER: 'Other',
  };
  const key = source.trim().toUpperCase();
  if (map[key]) return map[key];
  return key
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

export function formatAniListStatus(status?: string | null): string {
  if (!status) return 'Finished';
  const map: Record<string, string> = {
    FINISHED: 'Finished',
    RELEASING: 'Airing',
    NOT_YET_RELEASED: 'Upcoming',
    CANCELLED: 'Cancelled',
    HIATUS: 'Hiatus',
  };
  return map[status.trim().toUpperCase()] || 'Finished';
}

export function formatAniListFormat(format?: string | null): string {
  if (!format) return 'TV';
  const map: Record<string, string> = {
    TV: 'TV',
    TV_SHORT: 'TV Short',
    MOVIE: 'Movie',
    SPECIAL: 'Special',
    OVA: 'OVA',
    ONA: 'ONA',
    MUSIC: 'Music',
  };
  return map[format.trim().toUpperCase()] || format.trim();
}

export function deriveContentAdvisories(genres?: string[] | null): string {
  const lower = (genres ?? []).map((g) => g.toLowerCase());
  const advisories: string[] = [];
  if (
    lower.some((g) =>
      ['action', 'thriller', 'horror', 'psychological', 'dark fantasy'].includes(g)
    )
  ) {
    advisories.push('Violence');
  }
  if (lower.some((g) => ['drama', 'psychological', 'comedy', 'action'].includes(g))) {
    advisories.push('Language');
  }
  if (
    lower.some((g) => ['thriller', 'horror', 'mystery', 'psychological'].includes(g))
  ) {
    advisories.push('Threat');
  }
  if (advisories.length === 0) {
    return 'Violence, Language, Threat';
  }
  return advisories.join(', ');
}

export function extractExternalSiteLinks(
  links?: Array<{ site: string; url: string }> | null
): { officialUrl?: string; twitterHandle?: string; twitterUrl?: string } {
  if (!Array.isArray(links) || links.length === 0) {
    return {};
  }

  const official = links.find(
    (l) =>
      l?.site?.toLowerCase().includes('official') &&
      typeof l?.url === 'string' &&
      l.url.startsWith('http')
  );

  const twitter = links.find(
    (l) =>
      (l?.site?.toLowerCase().includes('twitter') ||
        l?.url?.includes('twitter.com/') ||
        l?.url?.includes('x.com/')) &&
      typeof l?.url === 'string' &&
      l.url.startsWith('http')
  );

  let twitterHandle: string | undefined;
  if (twitter?.url) {
    const match = twitter.url.match(/(?:twitter\.com|x\.com)\/(@?[A-Za-z0-9_]+)/i);
    if (match?.[1]) {
      twitterHandle = match[1].startsWith('@') ? match[1] : `@${match[1]}`;
    }
  }

  return {
    officialUrl: official?.url,
    twitterHandle,
    twitterUrl: twitter?.url,
  };
}

export type WatchStatus =
  | 'watching'
  | 'planToWatch'
  | 'completed'
  | 'paused'
  | 'dropped';

export const WATCH_STATUS_LABELS: Record<WatchStatus, string> = {
  watching: 'Watching',
  planToWatch: 'Plan to Watch',
  completed: 'Completed',
  paused: 'Paused',
  dropped: 'Dropped',
};

export const ANIKURA_GENRES: string[] = [
  'All',
  'Comedy',
  'Action',
  'Fantasy',
  'Adventure',
  'Drama',
  'Sci-Fi',
  'Romance',
  'Slice of Life',
  'Supernatural',
  'Mystery',
  'Ecchi',
  'Psychological',
  'Horror',
  'Mecha',
  'Sports',
  'Music',
  'Thriller',
  'Mahou Shoujo',
];

export function setAnimeWatchStatus(
  statusMap: Record<string, WatchStatus>,
  animeId: string,
  status: WatchStatus | null
): Record<string, WatchStatus> {
  const next = { ...statusMap };
  if (!status) {
    delete next[animeId];
    return next;
  }
  next[animeId] = status;
  return next;
}

export const CONTINUE_WATCHING_STORAGE_KEY = 'anikura_history_v1';

export interface WatchHistoryRecord {
  animeId: string;
  season: number;
  episode?: number;
  episodeNumber: number;
  episodeTitle: string;
  currentTime?: number;
  duration?: number;
  progress: number;
  watchedAt: number;
  title?: string;
  heroUrl?: string;
  posterUrl?: string;
}

export function formatResumeClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function normalizeWatchHistoryRecord(
  raw: unknown
): WatchHistoryRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const animeId =
    typeof obj.animeId === 'string' && obj.animeId.trim()
      ? obj.animeId.trim()
      : null;
  if (!animeId) return null;

  const rawEp = Number(obj.episodeNumber ?? obj.episode ?? 1);
  const episodeNumber =
    Number.isFinite(rawEp) && rawEp >= 1 ? Math.floor(rawEp) : 1;
  const rawSeason = Number(obj.season ?? 1);
  const season =
    Number.isFinite(rawSeason) && rawSeason >= 1 ? Math.floor(rawSeason) : 1;

  const rawCurrentTime =
    typeof obj.currentTime === 'number' &&
    Number.isFinite(obj.currentTime) &&
    obj.currentTime >= 0
      ? Math.round(obj.currentTime * 10) / 10
      : undefined;

  const rawDuration =
    typeof obj.duration === 'number' &&
    Number.isFinite(obj.duration) &&
    obj.duration > 0
      ? Math.round(obj.duration * 10) / 10
      : undefined;

  let progress =
    typeof obj.progress === 'number' && Number.isFinite(obj.progress)
      ? clampProgress(obj.progress)
      : 0;
  if (
    rawCurrentTime !== undefined &&
    rawDuration !== undefined &&
    rawDuration > 0
  ) {
    progress = clampProgress((rawCurrentTime / rawDuration) * 100);
  }

  const watchedAt =
    typeof obj.watchedAt === 'number' && Number.isFinite(obj.watchedAt)
      ? obj.watchedAt
      : Date.now();

  const episodeTitle =
    typeof obj.episodeTitle === 'string' && obj.episodeTitle.trim()
      ? obj.episodeTitle.trim()
      : `Episode ${episodeNumber}`;

  return {
    animeId,
    season,
    episode: episodeNumber,
    episodeNumber,
    episodeTitle,
    ...(rawCurrentTime !== undefined ? { currentTime: rawCurrentTime } : {}),
    ...(rawDuration !== undefined ? { duration: rawDuration } : {}),
    progress,
    watchedAt,
    ...(typeof obj.title === 'string' && obj.title.trim()
      ? { title: obj.title.trim() }
      : {}),
    ...(typeof obj.heroUrl === 'string' && obj.heroUrl.trim()
      ? { heroUrl: obj.heroUrl.trim() }
      : {}),
    ...(typeof obj.posterUrl === 'string' && obj.posterUrl.trim()
      ? { posterUrl: obj.posterUrl.trim() }
      : {}),
  };
}

export function normalizeWatchHistoryList(raw: unknown): WatchHistoryRecord[] {
  if (!Array.isArray(raw)) return [];
  const results: WatchHistoryRecord[] = [];
  for (const item of raw) {
    const normalized = normalizeWatchHistoryRecord(item);
    if (normalized) results.push(normalized);
  }
  return results;
}

export function upsertWatchHistory(
  history: WatchHistoryRecord[],
  entry: WatchHistoryRecord,
  limit: number = 40
): WatchHistoryRecord[] {
  const episodeNumber = Math.max(
    1,
    Math.floor(entry.episodeNumber ?? entry.episode ?? 1)
  );
  const season = Math.max(1, Math.floor(entry.season || 1));

  const existing = history.find(
    (item) =>
      item.animeId === entry.animeId &&
      item.season === season &&
      item.episodeNumber === episodeNumber
  );

  const currentTime =
    typeof entry.currentTime === 'number' && Number.isFinite(entry.currentTime)
      ? Math.max(0, Math.round(entry.currentTime * 10) / 10)
      : existing?.currentTime;

  const duration =
    typeof entry.duration === 'number' &&
    Number.isFinite(entry.duration) &&
    entry.duration > 0
      ? Math.round(entry.duration * 10) / 10
      : existing?.duration;

  const computedProgress =
    typeof currentTime === 'number' &&
    typeof duration === 'number' &&
    duration > 0
      ? clampProgress((currentTime / duration) * 100)
      : clampProgress(entry.progress);

  const merged: WatchHistoryRecord = {
    animeId: entry.animeId,
    season,
    episode: episodeNumber,
    episodeNumber,
    episodeTitle:
      entry.episodeTitle || existing?.episodeTitle || `Episode ${episodeNumber}`,
    ...(currentTime !== undefined ? { currentTime } : {}),
    ...(duration !== undefined ? { duration } : {}),
    progress: computedProgress,
    watchedAt: entry.watchedAt,
    ...(entry.title || existing?.title
      ? { title: entry.title || existing?.title }
      : {}),
    ...(entry.heroUrl || existing?.heroUrl
      ? { heroUrl: entry.heroUrl || existing?.heroUrl }
      : {}),
    ...(entry.posterUrl || existing?.posterUrl
      ? { posterUrl: entry.posterUrl || existing?.posterUrl }
      : {}),
  };

  const filtered = history.filter(
    (item) =>
      !(
        item.animeId === entry.animeId &&
        item.season === season &&
        item.episodeNumber === episodeNumber
      )
  );
  return [merged, ...filtered].slice(0, limit);
}

export function removeWatchHistoryEntry(
  history: WatchHistoryRecord[],
  animeId: string,
  season: number,
  episodeNumber: number
): WatchHistoryRecord[] {
  return history.filter(
    (item) =>
      !(
        item.animeId === animeId &&
        item.season === season &&
        item.episodeNumber === episodeNumber
      )
  );
}

export function getContinueWatchingItems(
  history: WatchHistoryRecord[],
  limit: number = 12
): WatchHistoryRecord[] {
  if (!Array.isArray(history) || limit <= 0) return [];
  const sorted = [...history].sort(
    (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
  );
  const seenAnime = new Set<string>();
  const items: WatchHistoryRecord[] = [];
  for (const record of sorted) {
    if (!record.animeId || seenAnime.has(record.animeId)) continue;
    seenAnime.add(record.animeId);
    items.push(record);
    if (items.length >= limit) break;
  }
  return items;
}

export function getSavedResumeTime(
  history: WatchHistoryRecord[],
  animeId: string,
  season: number,
  episodeNumber: number
): number {
  const match = history.find(
    (item) =>
      item.animeId === animeId &&
      item.season === season &&
      (item.episodeNumber === episodeNumber || item.episode === episodeNumber)
  );
  if (!match || typeof match.currentTime !== 'number' || !Number.isFinite(match.currentTime)) {
    return 0;
  }
  if (match.currentTime < 1) return 0;
  if (
    typeof match.duration === 'number' &&
    Number.isFinite(match.duration) &&
    match.duration > 0 &&
    match.currentTime >= match.duration - 3
  ) {
    return 0;
  }
  return match.currentTime;
}

export function formatContinueWatchingMeta(
  record: Pick<
    WatchHistoryRecord,
    'season' | 'episodeNumber' | 'episode' | 'currentTime' | 'duration' | 'progress'
  >
): string {
  const safeSeason = Math.max(1, Math.floor(record.season || 1));
  const safeEp = Math.max(
    1,
    Math.floor(record.episodeNumber ?? record.episode ?? 1)
  );
  const cur = record.currentTime;
  if (typeof cur === 'number' && Number.isFinite(cur) && cur >= 1) {
    const ts = formatResumeClock(cur);
    if (
      typeof record.duration === 'number' &&
      Number.isFinite(record.duration) &&
      record.duration > cur
    ) {
      const minsLeft = Math.max(1, Math.ceil((record.duration - cur) / 60));
      return `S${safeSeason}, E${safeEp} • Left at ${ts} (${minsLeft}m left)`;
    }
    return `S${safeSeason}, E${safeEp} • Left at ${ts}`;
  }
  if (typeof record.progress === 'number' && record.progress > 0) {
    return `S${safeSeason}, E${safeEp} • ${clampProgress(record.progress)}%`;
  }
  return `S${safeSeason}, E${safeEp}`;
}

export interface BrowseableAnime extends SearchableAnime {
  rawFormat?: string;
  mediaFormat?: string;
  status?: string;
  averageScore?: number;
}

export type BrowseSortOption = 'POPULARITY' | 'SCORE' | 'YEAR' | 'TITLE';

export function filterAndSortBrowseAnime<T extends BrowseableAnime>(
  items: T[],
  options: {
    query?: string;
    genre?: string;
    format?: string;
    status?: string;
    sort?: BrowseSortOption;
  }
): T[] {
  const base = filterAnimeCatalog(
    items,
    options.query ?? '',
    options.genre ?? 'All'
  );

  const normalizedFormat = (options.format ?? 'ALL').toUpperCase();
  const normalizedStatus = (options.status ?? 'ALL').toUpperCase();

  const filtered = base.filter((item) => {
    if (normalizedFormat !== 'ALL') {
      const itemFmt = (item.rawFormat || item.mediaFormat || 'TV').toUpperCase();
      if (itemFmt !== normalizedFormat) return false;
    }
    if (normalizedStatus !== 'ALL') {
      const itemStatus = (item.status || 'FINISHED').toUpperCase();
      if (itemStatus !== normalizedStatus) return false;
    }
    return true;
  });

  const sortBy = options.sort ?? 'POPULARITY';
  if (sortBy === 'POPULARITY') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    if (sortBy === 'SCORE') {
      return (b.averageScore ?? 0) - (a.averageScore ?? 0);
    }
    if (sortBy === 'YEAR') {
      return Number(b.releaseYear || 0) - Number(a.releaseYear || 0);
    }
    return a.title.localeCompare(b.title);
  });
}

export function formatScheduleCountdown(
  airingAtSec: number,
  nowSec: number = Math.floor(Date.now() / 1000)
): { isAired: boolean; label: string } {
  const diff = airingAtSec - nowSec;
  if (diff <= 0) {
    return { isAired: true, label: 'Aired' };
  }
  const totalMinutes = Math.max(1, Math.floor(diff / 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return { isAired: false, label: `in ${days}d ${hours}h` };
  }
  return { isAired: false, label: `in ${hours}h ${minutes}m` };
}

export function formatScheduleClock(airingAtSec: number): string {
  const date = new Date(airingAtSec * 1000);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getScheduleDayKey(
  airingAtSec: number,
  nowMs: number = Date.now()
): string {
  const target = new Date(airingAtSec * 1000);
  const today = new Date(nowMs);
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  ).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return target.toLocaleDateString('en-US', { weekday: 'long' });
}

export interface ForumThreadRecord {
  id: string;
  title: string;
  body: string;
  category: string;
  author: string;
  authorBadge?: string;
  createdAt: number;
  lastActivityAt: number;
  pinned?: boolean;
  views: number;
  replies: Array<{
    id: string;
    author: string;
    authorBadge?: string;
    body: string;
    createdAt: number;
  }>;
}

export type ForumFilterTab = 'overview' | 'recent' | 'new' | 'subscribed';

export function filterForumThreads(
  threads: ForumThreadRecord[],
  options: {
    query?: string;
    category?: string;
    filter?: ForumFilterTab;
    subscribedIds?: string[];
  }
): ForumThreadRecord[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const cat = (options.category ?? 'All').trim().toLowerCase();
  const filter = options.filter ?? 'overview';
  const subscribed = options.subscribedIds ?? [];

  const filtered = threads.filter((t) => {
    if (cat !== 'all' && t.category.toLowerCase() !== cat) {
      return false;
    }
    if (filter === 'subscribed' && !subscribed.includes(t.id)) {
      return false;
    }
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.body.toLowerCase().includes(q) ||
      t.author.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    if (filter === 'new') {
      return b.createdAt - a.createdAt;
    }
    return b.lastActivityAt - a.lastActivityAt;
  });
}

export type CommentFormatAction =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'spoiler'
  | 'quote'
  | 'code'
  | 'link';

export function applyCommentFormatting(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: CommentFormatAction
): { nextValue: string; cursorPosition: number } {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const selected = value.slice(start, end) || 'text';

  let wrapped = selected;
  switch (action) {
    case 'bold':
      wrapped = `**${selected}**`;
      break;
    case 'italic':
      wrapped = `*${selected}*`;
      break;
    case 'underline':
      wrapped = `__${selected}__`;
      break;
    case 'strike':
      wrapped = `~~${selected}~~`;
      break;
    case 'spoiler':
      wrapped = `||${selected}||`;
      break;
    case 'quote':
      wrapped = `\n> ${selected}\n`;
      break;
    case 'code':
      wrapped = `\`${selected}\``;
      break;
    case 'link':
      wrapped = `[${selected}](https://anilist.co)`;
      break;
  }

  const nextValue = `${value.slice(0, start)}${wrapped}${value.slice(end)}`;
  return {
    nextValue,
    cursorPosition: start + wrapped.length,
  };
}

export interface CommentToken {
  type: 'text' | 'spoiler' | 'bold' | 'italic' | 'strike' | 'code';
  content: string;
}

export function parseCommentTokens(input: string): CommentToken[] {
  if (!input) return [];
  const regex = /(\|\|[^|]+\|\||\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\*[^*]+\*)/g;
  const tokens: CommentToken[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: 'text', content: input.slice(lastIndex, idx) });
    }
    const raw = match[0];
    if (raw.startsWith('||') && raw.endsWith('||')) {
      tokens.push({ type: 'spoiler', content: raw.slice(2, -2) });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', content: raw.slice(2, -2) });
    } else if (raw.startsWith('~~') && raw.endsWith('~~')) {
      tokens.push({ type: 'strike', content: raw.slice(2, -2) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', content: raw.slice(1, -1) });
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push({ type: 'italic', content: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'text', content: raw });
    }
    lastIndex = idx + raw.length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', content: input.slice(lastIndex) });
  }

  return tokens;
}

export function pickRandomCatalogId<T extends { id: string }>(
  items: T[],
  excludeId?: string,
  randomFn: () => number = Math.random
): string | null {
  if (!items || items.length === 0) return null;
  const candidates =
    items.length > 1 && excludeId
      ? items.filter((item) => item.id !== excludeId)
      : items;
  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(randomFn() * candidates.length))
  );
  return candidates[idx]?.id ?? null;
}

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}
