import type { AnimeEntry, ArtTheme } from '../data/mockData';
import type { AniListUserList } from '../api/authClient';
import type { WatchHistoryRecord, WatchStatus } from './catalog';

export const CUSTOM_LISTS_STORAGE_KEY = 'anikura_custom_lists_v1';
export const DOWNLOADED_IDS_STORAGE_KEY = 'anikura_downloaded_ids_v1';

export type LibrarySortMode = 'recent' | 'title' | 'studio';

export interface PlaylistGradientPreset {
  id: string;
  label: string;
  background: string;
  textColor: string;
}

export const PLAYLIST_GRADIENT_PRESETS: PlaylistGradientPreset[] = [
  {
    id: 'amber-dusk',
    label: 'Amber Dusk',
    background:
      'radial-gradient(circle at 20% 20%, #f7b874 0%, #c67c52 52%, #3a231b 100%)',
    textColor: '#111111',
  },
  {
    id: 'ocean-sky',
    label: 'Ocean Sky',
    background:
      'radial-gradient(circle at 25% 20%, #9bd6fb 0%, #4b8dc9 55%, #1d3557 100%)',
    textColor: '#0c1118',
  },
  {
    id: 'citrus-mist',
    label: 'Citrus Mist',
    background:
      'radial-gradient(circle at 30% 20%, #eef28f 0%, #98aa6b 54%, #1e293b 100%)',
    textColor: '#111111',
  },
  {
    id: 'rose-velvet',
    label: 'Rose Velvet',
    background:
      'radial-gradient(circle at 25% 20%, #f598b2 0%, #ba4972 56%, #451a30 100%)',
    textColor: '#111111',
  },
  {
    id: 'glacier-teal',
    label: 'Glacier Teal',
    background:
      'radial-gradient(circle at 20% 20%, #7de8f5 0%, #3d9299 54%, #2b1818 100%)',
    textColor: '#111111',
  },
  {
    id: 'violet-haze',
    label: 'Violet Haze',
    background:
      'radial-gradient(circle at 25% 20%, #c5a8ff 0%, #6d59b8 55%, #1c1936 100%)',
    textColor: '#111111',
  },
];

export interface CustomLibraryList {
  id: string;
  name: string;
  animeIds: string[];
  gradientId: string;
  createdAt: number;
  isDownloaded: boolean;
}

export interface LibraryPlaylistRow {
  id: string;
  title: string;
  subtitle: string;
  count: number;
  targetRoute: string;
  isFavoriteTile: boolean;
  isCustom: boolean;
  isDownloaded: boolean;
  gradient: PlaylistGradientPreset;
  coverText: string;
  coverUrl?: string;
  isAniList?: boolean;
  animeIds: string[];
}

export interface StudioSummary {
  name: string;
  slug: string;
  avatarUrl?: string;
  artTheme?: ArtTheme;
  seriesCount: number;
  animeList: AnimeEntry[];
}

export interface LibraryEpisodeItem {
  id: string;
  animeId: string;
  animeTitle: string;
  studio: string;
  season: number;
  episodeNumber: number;
  title: string;
  duration: string;
  coverUrl?: string;
  artTheme?: ArtTheme;
  isWatched: boolean;
  isDownloaded: boolean;
  addedOrder: number;
}

export interface LibraryEpisodeGroup {
  letter: string;
  items: LibraryEpisodeItem[];
}

export interface RecentlyAddedItem {
  kind: 'anime' | 'list';
  id: string;
  title: string;
  subtitle: string;
  targetRoute: string;
  anime?: AnimeEntry;
  coverUrl?: string;
  artTheme?: ArtTheme;
  isFavoriteTile?: boolean;
  gradient?: PlaylistGradientPreset;
  coverText?: string;
}

export function getInitials(name: string | undefined): string {
  const clean = (name || '').trim();
  if (!clean) return 'GG';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function readCustomLists(): CustomLibraryList[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomLibraryList =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.animeIds)
    );
  } catch {
    return [];
  }
}

export function writeCustomLists(lists: CustomLibraryList[]): void {
  try {
    localStorage.setItem(CUSTOM_LISTS_STORAGE_KEY, JSON.stringify(lists));
  } catch {
    // Ignore storage errors
  }
}

export function readDownloadedIds(seedAnimeIds: string[] = []): string[] {
  try {
    const raw = localStorage.getItem(DOWNLOADED_IDS_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === 'string');
      }
    }
  } catch {
    // Ignore storage errors
  }
  return seedAnimeIds.slice(0, 4);
}

export function writeDownloadedIds(ids: string[]): void {
  try {
    localStorage.setItem(DOWNLOADED_IDS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function toggleDownloadedId(currentIds: string[], animeId: string): string[] {
  if (currentIds.includes(animeId)) {
    return currentIds.filter((id) => id !== animeId);
  }
  return [animeId, ...currentIds];
}

export function createCustomListObject(params: {
  name: string;
  gradientId?: string;
  animeIds?: string[];
}): CustomLibraryList {
  const cleanName = params.name.trim();
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const now = Date.now();
  return {
    id: `custom-${slug || 'list'}-${now}`,
    name: cleanName,
    animeIds: params.animeIds ?? [],
    gradientId: params.gradientId || PLAYLIST_GRADIENT_PRESETS[0].id,
    createdAt: now,
    isDownloaded: true,
  };
}

export function resolveGradientPreset(gradientId?: string): PlaylistGradientPreset {
  return (
    PLAYLIST_GRADIENT_PRESETS.find((p) => p.id === gradientId) ??
    PLAYLIST_GRADIENT_PRESETS[0]
  );
}

/**
 * Resolves the active Library pool combining saved items first, then curated
 * catalog/trending shows so Library screens stay rich and immediately usable.
 */
export function buildUserCollectionPool(params: {
  libraryIds: string[];
  favoriteIds: string[];
  followingIds: string[];
  watchStatusMap: Record<string, WatchStatus>;
  watchHistory: WatchHistoryRecord[];
  catalogMap: Record<string, AnimeEntry>;
  trendingAnime: AnimeEntry[];
  limit?: number;
  includeCatalogFallback?: boolean;
}): AnimeEntry[] {
  const {
    libraryIds,
    favoriteIds,
    followingIds,
    watchStatusMap,
    watchHistory,
    catalogMap,
    trendingAnime,
    limit = 24,
    includeCatalogFallback = true,
  } = params;

  const orderedIds = [
    ...watchHistory.map((h) => h.animeId),
    ...favoriteIds,
    ...libraryIds,
    ...followingIds,
    ...Object.keys(watchStatusMap),
  ];

  const seen = new Set<string>();
  const result: AnimeEntry[] = [];

  for (const id of orderedIds) {
    if (!id || seen.has(id)) continue;
    const entry = catalogMap[id];
    if (entry) {
      seen.add(id);
      result.push(entry);
    }
  }

  if (!includeCatalogFallback) return result.slice(0, limit);

  for (const item of trendingAnime) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
    if (result.length >= limit) break;
  }

  return result.slice(0, limit);
}

export function buildLibraryPlaylists(params: {
  favoriteIds: string[];
  watchStatusMap: Record<string, WatchStatus>;
  followingIds: string[];
  customLists: CustomLibraryList[];
  userName: string;
  aniListLists?: AniListUserList[];
  aniListUserName?: string;
  useAniListAccountData?: boolean;
  downloadedOnly?: boolean;
  sortMode?: LibrarySortMode;
  catalogPool: AnimeEntry[];
}): LibraryPlaylistRow[] {
  const {
    favoriteIds,
    watchStatusMap,
    followingIds,
    customLists,
    userName,
    aniListLists = [],
    aniListUserName = userName,
    useAniListAccountData = false,
    downloadedOnly = false,
    sortMode = 'recent',
    catalogPool,
  } = params;

  const watchingIds = Object.entries(watchStatusMap)
    .filter(([, s]) => s === 'watching')
    .map(([id]) => id);
  const completedIds = Object.entries(watchStatusMap)
    .filter(([, s]) => s === 'completed')
    .map(([id]) => id);
  const planIds = Object.entries(watchStatusMap)
    .filter(([, s]) => s === 'planToWatch')
    .map(([id]) => id);

  const fallbackPoolIds = useAniListAccountData ? [] : catalogPool.map((a) => a.id);

  const favoriteRow: LibraryPlaylistRow = {
    id: 'favorite-episodes',
    title: 'Favorite Episodes',
    subtitle: userName || 'Your Vault',
    count: favoriteIds.length || (useAniListAccountData ? 0 : Math.min(8, fallbackPoolIds.length)),
    targetRoute: '/profile/playlist/essentials',
    isFavoriteTile: true,
    isCustom: false,
    isDownloaded: true,
    gradient: PLAYLIST_GRADIENT_PRESETS[0],
    coverText: 'Favorite Episodes',
    animeIds: favoriteIds.length > 0 ? favoriteIds : fallbackPoolIds.slice(0, 8),
  };

  const builtInRows: LibraryPlaylistRow[] = [
    {
      id: 'all-time-essentials',
      title: 'All-Time Favorite Anime!',
      subtitle: `${Math.max(favoriteIds.length, Math.min(12, fallbackPoolIds.length))} Shows`,
      count: Math.max(favoriteIds.length, Math.min(12, fallbackPoolIds.length)),
      targetRoute: '/profile/playlist/essentials',
      isFavoriteTile: false,
      isCustom: false,
      isDownloaded: true,
      gradient: PLAYLIST_GRADIENT_PRESETS[0],
      coverText: 'All-Time Favorite Anime!',
      animeIds: favoriteIds.length > 0 ? favoriteIds : fallbackPoolIds.slice(0, 10),
    },
    {
      id: 'currently-watching',
      title: 'Currently Watching',
      subtitle: `${watchingIds.length || Math.min(6, fallbackPoolIds.length)} Shows`,
      count: watchingIds.length || Math.min(6, fallbackPoolIds.length),
      targetRoute: '/profile/playlist/watchlist',
      isFavoriteTile: false,
      isCustom: false,
      isDownloaded: true,
      gradient: PLAYLIST_GRADIENT_PRESETS[1],
      coverText: 'Currently Watching',
      animeIds: watchingIds.length > 0 ? watchingIds : fallbackPoolIds.slice(0, 6),
    },
    {
      id: 'plan-to-watch',
      title: 'Plan to Watch',
      subtitle: `${planIds.length || Math.min(8, fallbackPoolIds.length)} Shows`,
      count: planIds.length || Math.min(8, fallbackPoolIds.length),
      targetRoute: '/profile/playlist/plan-to-watch',
      isFavoriteTile: false,
      isCustom: false,
      isDownloaded: false,
      gradient: PLAYLIST_GRADIENT_PRESETS[2],
      coverText: 'Plan to Watch',
      animeIds: planIds.length > 0 ? planIds : fallbackPoolIds.slice(2, 10),
    },
    {
      id: 'completed-classics',
      title: 'Completed Series',
      subtitle: `${completedIds.length || Math.min(5, fallbackPoolIds.length)} Shows`,
      count: completedIds.length || Math.min(5, fallbackPoolIds.length),
      targetRoute: '/profile/playlist/completed-classics',
      isFavoriteTile: false,
      isCustom: false,
      isDownloaded: true,
      gradient: PLAYLIST_GRADIENT_PRESETS[4],
      coverText: 'Completed',
      animeIds: completedIds.length > 0 ? completedIds : fallbackPoolIds.slice(1, 6),
    },
    {
      id: 'simulcast-following',
      title: 'Simulcast Following',
      subtitle: `${followingIds.length || Math.min(6, fallbackPoolIds.length)} Shows`,
      count: followingIds.length || Math.min(6, fallbackPoolIds.length),
      targetRoute: '/profile/playlist/simulcast-following',
      isFavoriteTile: false,
      isCustom: false,
      isDownloaded: false,
      gradient: PLAYLIST_GRADIENT_PRESETS[3],
      coverText: 'Simulcasts',
      animeIds: followingIds.length > 0 ? followingIds : fallbackPoolIds.slice(0, 6),
    },
  ];

  const customRows: LibraryPlaylistRow[] = customLists.map((list) => ({
    id: list.id,
    title: list.name,
    subtitle: `${list.animeIds.length} ${list.animeIds.length === 1 ? 'Show' : 'Shows'}`,
    count: list.animeIds.length,
    targetRoute: `/profile/playlist/${encodeURIComponent(list.name.toLowerCase().replace(/\s+/g, '-'))}`,
    isFavoriteTile: false,
    isCustom: true,
    isDownloaded: list.isDownloaded,
    gradient: resolveGradientPreset(list.gradientId),
    coverText: list.name,
    animeIds: list.animeIds,
  }));

  const aniListRows: LibraryPlaylistRow[] = aniListLists
    .filter((list) => Array.isArray(list.entries) && list.entries.length > 0)
    .map((list, index) => ({
      id: list.id,
      title: list.name,
      subtitle: `Created by ${aniListUserName || 'AniList user'}`,
      count: list.entries.length,
      targetRoute: `/profile/playlist/${encodeURIComponent(list.id)}`,
      isFavoriteTile: false,
      isCustom: true,
      isDownloaded: false,
      gradient: PLAYLIST_GRADIENT_PRESETS[(index + 1) % PLAYLIST_GRADIENT_PRESETS.length],
      coverText: list.name,
      coverUrl: list.entries[0]?.coverImage,
      isAniList: true,
      animeIds: list.entries.map((entry) => entry.animeId),
    }));

  let rows = [
    ...aniListRows,
    ...customRows,
    ...(useAniListAccountData ? [] : builtInRows),
  ];
  if (downloadedOnly) {
    rows = rows.filter((r) => r.isDownloaded);
  }

  if (sortMode === 'title') {
    rows = [...rows].sort((a, b) => a.title.localeCompare(b.title));
  }

  // Favorite Episodes stays pinned at the top just like Apple Music's Favorite Songs
  return [favoriteRow, ...rows];
}

export function buildStudioSummaries(params: {
  pool: AnimeEntry[];
  downloadedIds?: string[];
  downloadedOnly?: boolean;
  sortMode?: LibrarySortMode;
}): StudioSummary[] {
  const {
    pool,
    downloadedIds = [],
    downloadedOnly = false,
    sortMode = 'title',
  } = params;

  const filteredPool = downloadedOnly
    ? pool.filter((item) => downloadedIds.includes(item.id))
    : pool;

  const byStudio = new Map<string, AnimeEntry[]>();
  for (const anime of filteredPool) {
    const studioName = (anime.studio || '').trim();
    if (!studioName || studioName === 'Unknown Studio') continue;
    const list = byStudio.get(studioName) ?? [];
    list.push(anime);
    byStudio.set(studioName, list);
  }

  const summaries: StudioSummary[] = Array.from(byStudio.entries()).map(
    ([name, animeList]) => ({
      name,
      slug: encodeURIComponent(name),
      avatarUrl: animeList[0]?.posterUrl || animeList[0]?.heroUrl,
      artTheme: animeList[0]?.artTheme,
      seriesCount: animeList.length,
      animeList,
    })
  );

  if (sortMode === 'recent') {
    return summaries;
  }

  return summaries.sort((a, b) => a.name.localeCompare(b.name));
}

export function buildLibrarySeriesList(params: {
  pool: AnimeEntry[];
  downloadedIds?: string[];
  downloadedOnly?: boolean;
  studioFilter?: string;
  sortMode?: LibrarySortMode;
}): AnimeEntry[] {
  const {
    pool,
    downloadedIds = [],
    downloadedOnly = false,
    studioFilter,
    sortMode = 'recent',
  } = params;

  let items = [...pool];

  if (downloadedOnly) {
    items = items.filter((item) => downloadedIds.includes(item.id));
  }

  if (studioFilter && studioFilter.trim()) {
    const target = studioFilter.trim().toLowerCase();
    items = items.filter((item) => item.studio.toLowerCase() === target);
  }

  if (sortMode === 'title') {
    items.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortMode === 'studio') {
    items.sort((a, b) => a.studio.localeCompare(b.studio));
  }

  return items;
}

export function buildLibraryEpisodes(params: {
  pool: AnimeEntry[];
  watchedEpisodes: Record<string, boolean>;
  downloadedIds: string[];
  downloadedOnly?: boolean;
  favoritesOnly?: boolean;
  favoriteIds?: string[];
  episodesPerSeries?: number;
}): LibraryEpisodeItem[] {
  const {
    pool,
    watchedEpisodes,
    downloadedIds,
    downloadedOnly = false,
    favoritesOnly = false,
    favoriteIds = [],
    episodesPerSeries = 3,
  } = params;

  let sourceAnime = pool;
  if (downloadedOnly) {
    sourceAnime = sourceAnime.filter((a) => downloadedIds.includes(a.id));
  }
  if (favoritesOnly && favoriteIds.length > 0) {
    sourceAnime = sourceAnime.filter((a) => favoriteIds.includes(a.id));
  }

  const out: LibraryEpisodeItem[] = [];
  let order = 0;

  for (const anime of sourceAnime.slice(0, 18)) {
    const season = anime.seasons?.[0];
    const seasonNum = season?.seasonNumber ?? 1;
    const realEpisodes = season?.episodes ?? [];
    const total = anime.mediaFormat === 'MOVIE'
      ? 1
      : Math.min(episodesPerSeries, Math.max(realEpisodes.length, episodesPerSeries));

    for (let idx = 0; idx < total; idx++) {
      const epNum = idx + 1;
      const realEp = realEpisodes[idx];
      const epTitle =
        realEp?.title && !/^Episode \d+$/i.test(realEp.title)
          ? realEp.title
          : anime.mediaFormat === 'MOVIE'
            ? anime.title
            : `${anime.title} · Episode ${epNum}`;

      const episodeKey = `${anime.id}:s${seasonNum}:e${epNum}`;
      const isDownloaded =
        downloadedIds.includes(anime.id) || downloadedIds.includes(episodeKey);

      out.push({
        id: episodeKey,
        animeId: anime.id,
        animeTitle: anime.title,
        studio: anime.studio || 'Anime Studio',
        season: seasonNum,
        episodeNumber: epNum,
        title: epTitle,
        duration: realEp?.duration || `${anime.episodeDurationMinutes ?? 24}m`,
        coverUrl: realEp?.imageUrl || anime.posterUrl || anime.heroUrl,
        artTheme: anime.artTheme,
        isWatched: Boolean(watchedEpisodes[episodeKey]),
        isDownloaded,
        addedOrder: order++,
      });
    }
  }

  return out;
}

export function groupEpisodesAlphabetically(
  episodes: LibraryEpisodeItem[],
  groupBy: 'title' | 'studio' = 'title'
): { groups: LibraryEpisodeGroup[]; letters: string[] } {
  const sorted = [...episodes].sort((a, b) => {
    const valA = groupBy === 'studio' ? a.studio : a.title;
    const valB = groupBy === 'studio' ? b.studio : b.title;
    return valA.localeCompare(valB);
  });

  const buckets = new Map<string, LibraryEpisodeItem[]>();
  for (const ep of sorted) {
    const source = (groupBy === 'studio' ? ep.studio : ep.title).trim();
    const firstChar = source.charAt(0).toUpperCase();
    const letter = /[A-Z]/.test(firstChar) ? firstChar : '#';
    const arr = buckets.get(letter) ?? [];
    arr.push(ep);
    buckets.set(letter, arr);
  }

  const letters = Array.from(buckets.keys()).sort((a, b) => {
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a.localeCompare(b);
  });

  const groups: LibraryEpisodeGroup[] = letters.map((letter) => ({
    letter,
    items: buckets.get(letter) ?? [],
  }));

  return { groups, letters };
}

export function buildRecentlyWatchedOrAdded(params: {
  pool: AnimeEntry[];
  playlists: LibraryPlaylistRow[];
  watchHistory: WatchHistoryRecord[];
  userName: string;
  limit?: number;
}): RecentlyAddedItem[] {
  const { pool, playlists, watchHistory, userName, limit = 12 } = params;

  const items: RecentlyAddedItem[] = [];
  const usedAnimeIds = new Set<string>();

  // Top 2 recently watched / trending anime first (matches IMG_5639 top 2 covers)
  for (const h of watchHistory.slice(0, 2)) {
    const match = pool.find((a) => a.id === h.animeId);
    if (!match || usedAnimeIds.has(match.id)) continue;
    usedAnimeIds.add(match.id);
    items.push({
      kind: 'anime',
      id: `recent-anime-${match.id}`,
      title: match.title,
      subtitle: match.studio || match.genre,
      targetRoute: `/anime/${match.id}`,
      anime: match,
      coverUrl: match.posterUrl || match.heroUrl,
      artTheme: match.artTheme,
    });
  }

  for (const anime of pool) {
    if (items.filter((i) => i.kind === 'anime').length >= 2) break;
    if (usedAnimeIds.has(anime.id)) continue;
    usedAnimeIds.add(anime.id);
    items.push({
      kind: 'anime',
      id: `recent-anime-${anime.id}`,
      title: anime.title,
      subtitle: anime.studio || anime.genre,
      targetRoute: `/anime/${anime.id}`,
      anime,
      coverUrl: anime.posterUrl || anime.heroUrl,
      artTheme: anime.artTheme,
    });
  }

  // Favorite Episodes red-star card + top playlists (matches IMG_5640)
  for (const list of playlists.slice(0, 4)) {
    items.push({
      kind: 'list',
      id: `recent-list-${list.id}`,
      title: list.title,
      subtitle: list.isAniList ? list.subtitle : userName || list.subtitle,
      targetRoute: list.targetRoute,
      isFavoriteTile: list.isFavoriteTile,
      gradient: list.gradient,
      coverText: list.coverText,
      coverUrl: list.coverUrl,
    });
  }

  // Remaining anime from pool
  for (const anime of pool) {
    if (items.length >= limit) break;
    if (usedAnimeIds.has(anime.id)) continue;
    usedAnimeIds.add(anime.id);
    items.push({
      kind: 'anime',
      id: `recent-anime-${anime.id}`,
      title: anime.title,
      subtitle: anime.studio || anime.genre,
      targetRoute: `/anime/${anime.id}`,
      anime,
      coverUrl: anime.posterUrl || anime.heroUrl,
      artTheme: anime.artTheme,
    });
  }

  return items.slice(0, limit);
}

export function pickRandomItem<T>(items: T[]): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)] ?? null;
}
