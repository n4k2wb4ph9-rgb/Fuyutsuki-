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

export interface WatchHistoryRecord {
  animeId: string;
  season: number;
  episodeNumber: number;
  episodeTitle: string;
  progress: number;
  watchedAt: number;
}

export function upsertWatchHistory(
  history: WatchHistoryRecord[],
  entry: WatchHistoryRecord,
  limit: number = 40
): WatchHistoryRecord[] {
  const filtered = history.filter(
    (item) =>
      !(
        item.animeId === entry.animeId &&
        item.season === entry.season &&
        item.episodeNumber === entry.episodeNumber
      )
  );
  return [entry, ...filtered].slice(0, limit);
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
