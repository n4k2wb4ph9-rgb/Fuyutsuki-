import type { AnimeEntry } from '../data/mockData';
import type { WatchHistoryRecord, WatchStatus } from './catalog';
import { deriveProfilePaletteFromHex } from './profileColor';

export type TrackerProvider = 'google' | 'anilist' | 'mal' | 'kitsu';

export interface LinkedAccountConfig {
  provider: TrackerProvider;
  username?: string;
  token?: string;
  connectedAt?: number;
}

export interface ExternalProfileStats {
  completedCount: number;
  watchingCount: number;
  planToWatchCount: number;
  episodesWatched: number;
  minutesWatched: number;
  meanScore?: number;
  favoriteGenres?: Array<{ genre: string; count: number }>;
}

export interface ExternalUserProfile {
  provider: TrackerProvider;
  username: string;
  avatarUrl?: string;
  bannerUrl?: string;
  about?: string;
  stats: ExternalProfileStats;
  /** All mapped anime from lists + favourites */
  entries?: AnimeEntry[];
  favorites?: AnimeEntry[];
  watching?: AnimeEntry[];
  completed?: AnimeEntry[];
  planToWatch?: AnimeEntry[];
  statusMap?: Record<string, WatchStatus>;
  publicDataIncomplete?: boolean;
}

export interface ProfileStatsSummary {
  completedCount: number;
  watchingCount: number;
  planToWatchCount: number;
  episodesWatched: number;
  totalMinutesWatched: number;
  totalDaysWatched: string;
  meanScore: number;
  favoritesCount: number;
}

export interface ContinueWatchingBlockItem {
  animeId: string;
  title: string;
  season: number;
  episodeNumber: number;
  episodeTitle: string;
  currentTime: number;
  duration: number;
  progressPercent: number;
  minutesLeftLabel: string;
  posterUrl?: string;
}

export interface FranchiseCollectionItem {
  id: string;
  name: string;
  year: string;
  entryCount: number;
  coverUrl?: string;
  primaryAnime: AnimeEntry;
}

export interface TrailerCardItem {
  id: string;
  animeId: string;
  title: string;
  year: string;
  thumbnailUrl?: string;
  url?: string;
  anime: AnimeEntry;
}

export interface ProfilePlaylistCard {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  headerBgClass: string;
  headerTextClass: string;
  coverUrl?: string;
  items: AnimeEntry[];
  targetRoute: string;
}

export interface FavoriteGenreCard {
  genre: string;
  slug: string;
  count: number;
  coverUrl?: string;
  artTheme?: AnimeEntry['artTheme'];
}

export interface VideoEssayItem {
  id: string;
  episodeBadge: string;
  showName: string;
  title: string;
  description: string;
  coverUrl?: string;
  duration: string;
  relatedAnimeId?: string;
  /** External podcast / essay URL (Apple Podcasts, YouTube, site) */
  url?: string;
  platform?: string;
}

/** Other user accounts suggested on the profile (not anime titles). */
export interface SimilarTasteItem {
  id: string;
  name: string;
  subtitle: string;
  avatarUrl?: string;
  /** Optional local anime id fallback — prefer profileUrl for accounts */
  animeId?: string;
  /** External or in-app profile link */
  profileUrl?: string;
  provider?: 'anilist' | 'mal' | 'kitsu' | 'local';
}

export interface ProfileDynamicPalette {
  topGlow: string;
  midGlow: string;
  bottomBg: string;
  deepBg?: string;
  accentHex: string;
}

export const LINKED_ACCOUNTS_STORAGE_KEY = 'anikura_linked_accounts_v1';

export function readLinkedAccounts(): Record<TrackerProvider, LinkedAccountConfig | null> {
  const empty: Record<TrackerProvider, LinkedAccountConfig | null> = {
    google: null,
    anilist: null,
    mal: null,
    kitsu: null,
  };
  try {
    const raw = localStorage.getItem(LINKED_ACCOUNTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<TrackerProvider, LinkedAccountConfig | null>>;
      return {
        google: parsed.google ?? null,
        anilist: parsed.anilist ?? null,
        mal: parsed.mal ?? null,
        kitsu: parsed.kitsu ?? null,
      };
    }
    // Check common standalone auth token keys in localStorage if another auth flow stored them
    const anilistToken = localStorage.getItem('anilist_token') || localStorage.getItem('anilist_access_token');
    const malToken = localStorage.getItem('mal_token') || localStorage.getItem('mal_access_token');
    const kitsuToken = localStorage.getItem('kitsu_token') || localStorage.getItem('kitsu_access_token');
    const googleUser = localStorage.getItem('google_user_name');
    if (anilistToken) {
      empty.anilist = { provider: 'anilist', token: anilistToken };
    }
    if (malToken) {
      empty.mal = { provider: 'mal', token: malToken };
    }
    if (kitsuToken) {
      empty.kitsu = { provider: 'kitsu', token: kitsuToken };
    }
    if (googleUser) {
      empty.google = { provider: 'google', username: googleUser };
    }
  } catch {
    // Ignore storage read errors
  }
  return empty;
}

export function writeLinkedAccounts(
  accounts: Record<TrackerProvider, LinkedAccountConfig | null>
): void {
  try {
    localStorage.setItem(LINKED_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage write errors
  }
}

export function computeProfileStats(params: {
  watchStatusMap: Record<string, WatchStatus>;
  watchedEpisodes: Record<string, boolean>;
  watchHistory: WatchHistoryRecord[];
  favoriteIds: string[];
  catalogMap: Record<string, AnimeEntry>;
  externalStats?: ExternalProfileStats | null;
}): ProfileStatsSummary {
  const {
    watchStatusMap,
    watchedEpisodes,
    watchHistory,
    favoriteIds,
    catalogMap,
    externalStats,
  } = params;

  const statuses = Object.values(watchStatusMap);
  const localCompleted = statuses.filter((s) => s === 'completed').length;
  const localWatching = statuses.filter((s) => s === 'watching').length;
  const localPlanToWatch = statuses.filter((s) => s === 'planToWatch').length;

  const checkedEpCount = Object.values(watchedEpisodes).filter(Boolean).length;
  const completedCatalogEps = Object.entries(watchStatusMap)
    .filter(([, status]) => status === 'completed')
    .reduce((sum, [id]) => sum + Math.max(catalogMap[id]?.totalEpisodes ?? 12, 1), 0);

  const localEpisodes = Math.max(checkedEpCount + watchHistory.length, completedCatalogEps);
  const localMinutes =
    localEpisodes * 24 +
    watchHistory.reduce((acc, item) => acc + Math.round((item.currentTime || 0) / 60), 0);

  const completedCount = externalStats?.completedCount ?? localCompleted;
  const watchingCount = externalStats?.watchingCount ?? localWatching;
  const planToWatchCount = externalStats?.planToWatchCount ?? localPlanToWatch;
  const episodesWatched = externalStats?.episodesWatched ?? localEpisodes;
  const totalMinutesWatched = externalStats?.minutesWatched ?? localMinutes;
  const totalDaysWatched = (totalMinutesWatched / (60 * 24)).toFixed(1);

  const scoredItems = Object.keys(watchStatusMap)
    .map((id) => catalogMap[id]?.averageScore)
    .filter((score): score is number => typeof score === 'number' && score > 0);
  const localMeanScore =
    scoredItems.length > 0
      ? Math.round(scoredItems.reduce((a, b) => a + b, 0) / scoredItems.length)
      : 86;

  return {
    completedCount,
    watchingCount,
    planToWatchCount,
    episodesWatched,
    totalMinutesWatched,
    totalDaysWatched,
    meanScore: externalStats?.meanScore ?? localMeanScore,
    favoritesCount: favoriteIds.length,
  };
}

export function deriveDynamicProfilePalette(
  accentHex?: string
): ProfileDynamicPalette {
  const normalized = (accentHex || '').trim().toLowerCase();
  const presets: Record<string, ProfileDynamicPalette> = {
    '#0a84ff': {
      topGlow: '#0F4C75',
      midGlow: '#082E49',
      bottomBg: '#041421',
      deepBg: '#030B12',
      accentHex: '#0A84FF',
    },
    '#64d2ff': {
      topGlow: '#0E4D64',
      midGlow: '#083142',
      bottomBg: '#041720',
      deepBg: '#030D12',
      accentHex: '#64D2FF',
    },
    '#ff453a': {
      topGlow: '#5C1B24',
      midGlow: '#2F1019',
      bottomBg: '#12070C',
      deepBg: '#090406',
      accentHex: '#FF453A',
    },
    '#ff375f': {
      topGlow: '#581B38',
      midGlow: '#2D0F22',
      bottomBg: '#110710',
      deepBg: '#090408',
      accentHex: '#FF375F',
    },
    '#bf5af2': {
      topGlow: '#3A1E5A',
      midGlow: '#1F1033',
      bottomBg: '#0B0615',
      deepBg: '#06030C',
      accentHex: '#BF5AF2',
    },
    '#30d158': {
      topGlow: '#114A35',
      midGlow: '#0A2C21',
      bottomBg: '#04140F',
      deepBg: '#020B08',
      accentHex: '#30D158',
    },
    '#ff9f0a': {
      topGlow: '#543511',
      midGlow: '#2C1B09',
      bottomBg: '#120B04',
      deepBg: '#0A0602',
      accentHex: '#FF9F0A',
    },
  };

  if (presets[normalized]) {
    return presets[normalized];
  }

  if (normalized) {
    const derived = deriveProfilePaletteFromHex(accentHex);
    return {
      topGlow: derived.topGlow,
      midGlow: derived.midGlow,
      bottomBg: derived.bottomBg,
      deepBg: derived.deepBg,
      accentHex: derived.accentHex,
    };
  }

  // Default deep oceanic Apple Music gradient inspired by IMG_5606 - IMG_5611
  return {
    topGlow: '#104966',
    midGlow: '#0A3145',
    bottomBg: '#061D29',
    deepBg: '#030E15',
    accentHex: '#38BDF8',
  };
}

export function buildContinueWatchingBlocks(
  watchHistory: WatchHistoryRecord[],
  catalogMap: Record<string, AnimeEntry>,
  fallbackPool: AnimeEntry[]
): ContinueWatchingBlockItem[] {
  const realBlocks: ContinueWatchingBlockItem[] = watchHistory.slice(0, 4).map((item) => {
    const entry = catalogMap[item.animeId];
    const currentTime = item.currentTime ?? 0;
    const duration = item.duration && item.duration > 60 ? item.duration : 24 * 60;
    const progressPercent = Math.min(
      96,
      Math.max(8, Math.round((currentTime / duration) * 100))
    );
    const remainingMin = Math.max(1, Math.round((duration - currentTime) / 60));

    return {
      animeId: item.animeId,
      title: entry?.title || item.title || `Anime #${item.animeId}`,
      season: item.season || 1,
      episodeNumber: item.episodeNumber || 1,
      episodeTitle: item.episodeTitle || `Episode ${item.episodeNumber || 1}`,
      currentTime,
      duration,
      progressPercent,
      minutesLeftLabel: `${remainingMin}m left`,
      posterUrl: entry?.posterUrl || item.posterUrl || item.heroUrl,
    };
  });

  if (realBlocks.length > 0) {
    return realBlocks;
  }

  // Synthesize crisp resume previews from trending series when watch history is empty
  return fallbackPool
    .filter((a) => a.mediaFormat !== 'MOVIE')
    .slice(0, 3)
    .map((anime, idx) => {
      const ep = [12, 4, 8][idx] ?? 1;
      const pct = [62, 35, 84][idx] ?? 50;
      const minsLeft = [9, 16, 4][idx] ?? 12;
      return {
        animeId: anime.id,
        title: anime.title,
        season: 1,
        episodeNumber: ep,
        episodeTitle: `Episode ${ep}`,
        currentTime: Math.round((24 * 60 * pct) / 100),
        duration: 24 * 60,
        progressPercent: pct,
        minutesLeftLabel: `${minsLeft}m left`,
        posterUrl: anime.posterUrl,
      };
    });
}

function normalizeFranchiseKey(title: string): string {
  return title
    .replace(/:\s.*$/, '')
    .replace(/\s+(Season|Part|Cour|2nd|3rd|Final|Movie|\d+).*$/i, '')
    .trim();
}

export function buildFranchiseCollections(
  pool: AnimeEntry[],
  limit: number = 8
): FranchiseCollectionItem[] {
  const grouped = new Map<string, AnimeEntry[]>();
  for (const anime of pool) {
    const key = normalizeFranchiseKey(anime.title) || anime.title;
    const list = grouped.get(key) ?? [];
    list.push(anime);
    grouped.set(key, list);
  }

  const out: FranchiseCollectionItem[] = [];
  for (const [name, entries] of grouped.entries()) {
    const primary = entries[0];
    if (!primary) continue;
    const relatedCount = Math.max(entries.length, (primary.relatedItems?.length ?? 0) + 1);
    out.push({
      id: `franchise-${primary.id}`,
      name,
      year: primary.releaseYear || '2025',
      entryCount: relatedCount,
      coverUrl: primary.posterUrl || primary.bannerImage || primary.heroUrl,
      primaryAnime: primary,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export function buildProfileTrailers(
  pool: AnimeEntry[],
  limit: number = 8
): TrailerCardItem[] {
  const seen = new Set<string>();
  const items: TrailerCardItem[] = [];

  const prioritized = [...pool].sort((a, b) => {
    const aHasTrailer = a.trailers?.[0]?.thumbnailUrl ? 1 : 0;
    const bHasTrailer = b.trailers?.[0]?.thumbnailUrl ? 1 : 0;
    if (aHasTrailer !== bHasTrailer) return bHasTrailer - aHasTrailer;
    return (b.averageScore ?? 0) - (a.averageScore ?? 0);
  });

  for (const anime of prioritized) {
    if (seen.has(anime.id)) continue;
    seen.add(anime.id);
    const firstTrailer = anime.trailers?.[0];
    const thumb =
      firstTrailer?.thumbnailUrl ||
      anime.bannerImage ||
      anime.heroUrl ||
      anime.posterUrl;
    if (!thumb) continue;

    items.push({
      id: firstTrailer?.id || `pv-${anime.id}`,
      animeId: anime.id,
      title: firstTrailer?.title || `${anime.title} Opening PV`,
      year: anime.releaseYear || '2025',
      thumbnailUrl: thumb,
      url: firstTrailer?.url,
      anime,
    });
    if (items.length >= limit) break;
  }

  return items;
}

export function buildProfilePlaylists(params: {
  favoriteEntries: AnimeEntry[];
  watchingEntries: AnimeEntry[];
  planEntries: AnimeEntry[];
  fallbackPool: AnimeEntry[];
}): ProfilePlaylistCard[] {
  const { favoriteEntries, watchingEntries, planEntries, fallbackPool } = params;

  const essentialsPool =
    favoriteEntries.length > 0 ? favoriteEntries : fallbackPool.slice(0, 8);
  const watchlistPool =
    watchingEntries.length > 0 ? watchingEntries : fallbackPool.slice(3, 11);
  const planPool =
    planEntries.length > 0 ? planEntries : fallbackPool.slice(6, 14);

  return [
    {
      id: 'playlist-essentials',
      kicker: 'Essentials',
      title: 'Top Essentials',
      subtitle: `${essentialsPool.length} Anime · Curated`,
      headerBgClass: 'bg-[#7DD3FC]',
      headerTextClass: 'text-[#082F49]',
      coverUrl: essentialsPool[0]?.posterUrl || essentialsPool[0]?.heroUrl,
      items: essentialsPool,
      targetRoute: '/profile/playlist/essentials',
    },
    {
      id: 'playlist-watchlist',
      kicker: 'Watchlist',
      title: 'Currently Watching',
      subtitle: `${watchlistPool.length} Active Series`,
      headerBgClass: 'bg-[#93C5FD]',
      headerTextClass: 'text-[#0F172A]',
      coverUrl: watchlistPool[0]?.posterUrl || watchlistPool[0]?.heroUrl,
      items: watchlistPool,
      targetRoute: '/profile/playlist/watchlist',
    },
    {
      id: 'playlist-plan',
      kicker: 'Up Next',
      title: 'Plan to Watch',
      subtitle: `${planPool.length} Saved Titles`,
      headerBgClass: 'bg-[#C4B5FD]',
      headerTextClass: 'text-[#1E1B4B]',
      coverUrl: planPool[0]?.posterUrl || planPool[0]?.heroUrl,
      items: planPool,
      targetRoute: '/profile/playlist/plan-to-watch',
    },
  ];
}

export function buildFavoriteGenres(
  trackedEntries: AnimeEntry[],
  fallbackPool: AnimeEntry[],
  externalGenres?: Array<{ genre: string; count: number }>
): FavoriteGenreCard[] {
  const sourcePool = trackedEntries.length >= 3 ? trackedEntries : fallbackPool;
  const counts = new Map<string, { count: number; sample?: AnimeEntry }>();

  if (externalGenres && externalGenres.length > 0) {
    for (const item of externalGenres) {
      const sample = fallbackPool.find(
        (a) =>
          a.genre?.toLowerCase() === item.genre.toLowerCase() ||
          a.genres?.some((g) => g.toLowerCase() === item.genre.toLowerCase())
      );
      counts.set(item.genre, { count: item.count, sample });
    }
  } else {
    for (const anime of sourcePool) {
      const genres = anime.genres?.length ? anime.genres : [anime.genre];
      for (const genre of genres) {
        if (!genre || genre === 'Anime') continue;
        const current = counts.get(genre);
        counts.set(genre, {
          count: (current?.count ?? 0) + 1,
          sample: current?.sample ?? anime,
        });
      }
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)
    .map(([genre, info]) => ({
      genre,
      slug: genre.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      count: info.count,
      coverUrl: info.sample?.posterUrl || info.sample?.heroUrl,
      artTheme: info.sample?.artTheme,
    }));
}

export function buildVideoEssays(pool: AnimeEntry[]): VideoEssayItem[] {
  const spotlight = pool.slice(0, 6);
  // Real anime podcasts / video-essay channels with public episode or show URLs.
  const templates: Array<
    Omit<VideoEssayItem, 'id' | 'coverUrl' | 'relatedAnimeId'> & { coverFallback?: string }
  > = [
    {
      episodeBadge: 'Show',
      showName: 'Anime Sushi',
      title: 'Weekly Anime Reviews & Season Chats',
      description:
        'A long-running anime podcast covering seasonal picks, industry news, and deep-dive episode discussions.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/anime-sushi/id1212942185',
      platform: 'Apple Podcasts',
      coverFallback:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/8e/4c/2d/8e4c2d6a-0c0a-5f5c-9b9a-0b0b0b0b0b0b/mza_120000000000000000.jpeg/600x600bb.jpg',
    },
    {
      episodeBadge: 'Show',
      showName: 'The Anime Effect',
      title: 'Stories Behind the Stories',
      description:
        'Interviews with voice actors, creators, and fans about how anime shapes culture and careers.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/the-anime-effect/id1498472344',
      platform: 'Apple Podcasts',
    },
    {
      episodeBadge: 'YT',
      showName: 'Glass Reflection',
      title: 'In-Depth Anime Video Essays',
      description:
        'Long-form analysis of themes, direction, and adaptation craft across classic and modern series.',
      duration: 'Essays',
      url: 'https://www.youtube.com/@GlassReflection',
      platform: 'YouTube',
    },
    {
      episodeBadge: 'YT',
      showName: "Mother's Basement",
      title: 'Openings, Endings & Industry Breakdowns',
      description:
        'Video essays on OP/ED craft, seasonal production, and the business side of anime.',
      duration: 'Essays',
      url: 'https://www.youtube.com/@MothersBasementOfficial',
      platform: 'YouTube',
    },
    {
      episodeBadge: 'Show',
      showName: 'Junk Food Podcast',
      title: 'Anime, Games & Pop Culture',
      description:
        'Casual long-form talks about anime seasons, adaptations, and what the community is watching.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/junk-food-podcast/id1461659616',
      platform: 'Apple Podcasts',
    },
    {
      episodeBadge: 'YT',
      showName: 'Gigguk',
      title: 'Season Recaps & Anime Comedy Essays',
      description:
        'Popular video essays and seasonal roundups that map what the mainstream anime audience is into.',
      duration: 'Essays',
      url: 'https://www.youtube.com/@Gigguk',
      platform: 'YouTube',
    },
  ];

  return templates.map((tpl, idx) => {
    const { coverFallback, ...rest } = tpl;
    return {
      id: `essay-${idx + 1}`,
      ...rest,
      coverUrl:
        spotlight[idx]?.posterUrl ||
        spotlight[idx]?.heroUrl ||
        coverFallback,
      relatedAnimeId: spotlight[idx]?.id,
    };
  });
}

/** @deprecated Use buildVideoEssays. */
export const buildVideoEssays_DEPRECATED = buildVideoEssays;

export function buildSimilarTasteItems(pool: AnimeEntry[]): SimilarTasteItem[] {
  // Prefer curated real AniList community accounts over anime posters.
  // Avatars resolve live via hydrateCommunityUsers(); this is the offline skeleton.
  const curated: SimilarTasteItem[] = [
    {
      id: 'user-anilist',
      name: 'AniList',
      subtitle: 'Official · AniList',
      profileUrl: 'https://anilist.co/user/AniList/',
      provider: 'anilist',
      avatarUrl: 'https://anilist.co/img/icons/android-chrome-512x512.png',
    },
    {
      id: 'user-son',
      name: 'Sono',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Sono/',
      provider: 'anilist',
    },
    {
      id: 'user-josh',
      name: 'Josh',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Josh/',
      provider: 'anilist',
    },
    {
      id: 'user-red',
      name: 'Red',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Red/',
      provider: 'anilist',
    },
    {
      id: 'user-yuki',
      name: 'Yuki',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Yuki/',
      provider: 'anilist',
    },
    {
      id: 'user-kai',
      name: 'Kai',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Kai/',
      provider: 'anilist',
    },
    {
      id: 'user-aria',
      name: 'Aria',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Aria/',
      provider: 'anilist',
    },
    {
      id: 'user-nova',
      name: 'Nova',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Nova/',
      provider: 'anilist',
    },
  ];

  // If the library pool is empty, still show accounts.
  void pool;
  return curated;
}

/** Fetch live AniList avatars / stats for community account chips. */
export async function hydrateCommunityUsers_DEPRECATED(
  users: SimilarTasteItem[],
  signal?: AbortSignal
): Promise<SimilarTasteItem[]> {
  const query = `
    query ($name: String) {
      User(name: $name) {
        id
        name
        avatar { large medium }
        statistics {
          anime {
            count
            meanScore
          }
        }
      }
    }
  `;

  const results = await Promise.all(
    users.map(async (user) => {
      if (user.provider !== 'anilist' || !user.name) return user;
      try {
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Client-Name': 'Anikura',
          },
          body: JSON.stringify({ query, variables: { name: user.name } }),
          signal,
        });
        if (!res.ok) return user;
        const json = (await res.json()) as {
          data?: {
            User?: {
              name?: string;
              avatar?: { large?: string; medium?: string };
              statistics?: { anime?: { count?: number; meanScore?: number } };
            } | null;
          };
        };
        const u = json.data?.User;
        if (!u?.name) return user;
        const count = u.statistics?.anime?.count;
        const mean = u.statistics?.anime?.meanScore;
        const subtitleParts: string[] = [];
        if (typeof count === 'number') subtitleParts.push(`${count} anime`);
        if (typeof mean === 'number' && mean > 0) subtitleParts.push(`★ ${mean}`);
        return {
          ...user,
          name: u.name,
          avatarUrl: u.avatar?.large || u.avatar?.medium || user.avatarUrl,
          subtitle: subtitleParts.length
            ? subtitleParts.join(' · ')
            : user.subtitle,
          profileUrl: `https://anilist.co/user/${encodeURIComponent(u.name)}/`,
        };
      } catch {
        return user;
      }
    })
  );

  return results;
}

const ANILIST_USER_CORE_QUERY = `
  query ($name: String) {
    User(name: $name) {
      id
      name
      about(asHtml: false)
      avatar { large medium }
      bannerImage
      statistics {
        anime {
          count
          meanScore
          minutesWatched
          episodesWatched
          genres(limit: 8, sort: COUNT_DESC) {
            genre
            count
          }
          statuses {
            status
            count
          }
        }
      }
    }
  }
`;

const ANILIST_USER_FAVORITES_QUERY = `
  query ($name: String) {
    User(name: $name) {
      id
      favourites {
        anime(page: 1, perPage: 24) {
          nodes {
            id
            idMal
            title { romaji english native }
            coverImage { large extraLarge color }
            bannerImage
            trailer { id site thumbnail }
            seasonYear
            episodes
            duration
            averageScore
            genres
            format
            studios(isMain: true) { nodes { name } }
          }
        }
      }
    }
  }
`;

const ANILIST_USER_LIST_QUERY = `
  query ($name: String) {
    Page(page: 1, perPage: 50) {
      mediaList(userName: $name, type: ANIME, status: __STATUS__, sort: UPDATED_TIME_DESC) {
        status
        media {
          id
          idMal
          title { romaji english native }
          coverImage { large extraLarge color }
          bannerImage
          trailer { id site thumbnail }
          seasonYear
          episodes
          duration
          averageScore
          genres
          format
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  }
`;

const ANILIST_PUBLIC_LIST_STATUSES = [
  'CURRENT',
  'REPEATING',
  'COMPLETED',
  'PLANNING',
] as const;

export interface AniListMediaNode {
  id?: number;
  idMal?: number | null;
  title?: { romaji?: string | null; english?: string | null; native?: string | null } | null;
  coverImage?: {
    large?: string | null;
    extraLarge?: string | null;
    color?: string | null;
  } | null;
  bannerImage?: string | null;
  trailer?: { id?: string | null; site?: string | null; thumbnail?: string | null } | null;
  seasonYear?: number | null;
  episodes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  genres?: string[] | null;
  format?: string | null;
  status?: string | null;
  studios?: { nodes?: Array<{ name?: string | null } | null> | null } | null;
  description?: string | null;
}

export function mapAniListMediaNodeToEntry(media: AniListMediaNode, index: number = 0): AnimeEntry | null {
  if (!media?.id) return null;
  const title =
    media.title?.english?.trim() ||
    media.title?.romaji?.trim() ||
    media.title?.native?.trim() ||
    `Anime #${media.id}`;
  const genres = (media.genres || []).filter(Boolean) as string[];
  const format = (media.format || '').toUpperCase();
  const poster =
    media.coverImage?.extraLarge || media.coverImage?.large || undefined;
  const banner = media.bannerImage || undefined;
  const artTheme = {
    from: '#0f172a',
    via: '#1e293b',
    to: '#020617',
    accent: media.coverImage?.color || '#38bdf8',
    motif: 'aurora' as const,
  };
  return {
    id: String(media.id),
    malId: media.idMal ?? undefined,
    anilistId: media.id,
    title,
    nativeTitle: media.title?.native || undefined,
    genre: genres[0] || 'Anime',
    genres: genres.length ? genres : ['Anime'],
    categoryLabel: genres[0] || 'Anime',
    releaseYear: media.seasonYear ? String(media.seasonYear) : '',
    rating: 'NR',
    studio: media.studios?.nodes?.[0]?.name || '',
    regionOfOrigin: 'Japan',
    badges: [],
    synopsis: (media.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    posterUrl: poster,
    bannerImage: banner,
    heroUrl: banner || poster,
    coverColor: media.coverImage?.color || undefined,
    trailers: media.trailer?.site?.toLowerCase() === 'youtube' && /^[a-zA-Z0-9_-]+$/.test(media.trailer.id || '') ? [{
      id: media.trailer.id!,
      title: `${title} Trailer`,
      url: `https://www.youtube.com/watch?v=${media.trailer.id}`,
      thumbnailUrl: media.trailer.thumbnail || undefined,
    }] : [],
    mediaFormat: format === 'MOVIE' ? 'MOVIE' : 'TV',
    rawFormat: format || undefined,
    totalEpisodes: media.episodes ?? undefined,
    episodeDurationMinutes: media.duration ?? undefined,
    averageScore: media.averageScore ?? undefined,
    status: media.status || undefined,
    relatedItems: [],
    relatedIds: [],
    seasons: [],
    cast: [],
    artTheme,
  };
}

function toLocalWatchStatus(status?: string | null): WatchStatus | undefined {
  switch (status?.toUpperCase()) {
    case 'CURRENT':
    case 'REPEATING':
      return 'watching';
    case 'COMPLETED':
      return 'completed';
    case 'PLANNING':
      return 'planToWatch';
    case 'PAUSED':
      return 'paused';
    case 'DROPPED':
      return 'dropped';
    default:
      return undefined;
  }
}

async function fetchAniListUserQuery(
  query: string,
  username: string,
  token?: string,
  signal?: AbortSignal
): Promise<{ user: AniListUserPayload | null; hasErrors: boolean }> {
  const resolvedQuery =
    token && !username
      ? query.replace('query ($name: String)', 'query').replace(
          'User(name: $name)',
          'Viewer'
        )
      : query;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Client-Name': 'Anikura',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      query: resolvedQuery,
      variables: username ? { name: username } : {},
    }),
    signal,
  });
  if (!response.ok) return { user: null, hasErrors: true };

  const json = (await response.json()) as {
    data?: {
      User?: AniListUserPayload | null;
      Viewer?: AniListUserPayload | null;
    };
    errors?: Array<{ message?: string }>;
  };
  return {
    user: json.data?.User ?? json.data?.Viewer ?? null,
    hasErrors: Boolean(json.errors?.length),
  };
}

async function fetchAniListStatusList(
  username: string,
  status: (typeof ANILIST_PUBLIC_LIST_STATUSES)[number],
  signal?: AbortSignal
): Promise<{ entries: AnimeEntry[]; hasErrors: boolean }> {
  const query = ANILIST_USER_LIST_QUERY.replace('__STATUS__', status);
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Client-Name': 'Anikura',
    },
    body: JSON.stringify({ query, variables: { name: username } }),
    signal,
  });
  if (!response.ok) return { entries: [], hasErrors: true };

  const json = (await response.json()) as {
    data?: {
      Page?: {
        mediaList?: Array<{
          status?: string | null;
          media?: AniListMediaNode | null;
        } | null> | null;
      } | null;
    };
    errors?: Array<{ message?: string }>;
  };
  const entries = (json.data?.Page?.mediaList ?? [])
    .map((item) =>
      item?.media ? mapAniListMediaNodeToEntry(item.media) : null
    )
    .filter((entry): entry is AnimeEntry => Boolean(entry));
  return {
    entries,
    hasErrors: Boolean(json.errors?.length),
  };
}

export async function fetchAniListPublicProfile(
  username: string,
  token?: string,
  signal?: AbortSignal
): Promise<ExternalUserProfile | null> {
  const cleanName = username.trim();
  if (!cleanName && !token) return null;

  const coreResult = await fetchAniListUserQuery(
    ANILIST_USER_CORE_QUERY,
    cleanName,
    token,
    signal
  );
  const user = coreResult.user;
  if (!user) return null;

  const [favoritesResult, ...listResults] = await Promise.allSettled([
    fetchAniListUserQuery(ANILIST_USER_FAVORITES_QUERY, cleanName, token, signal),
    ...ANILIST_PUBLIC_LIST_STATUSES.map((status) =>
      fetchAniListStatusList(cleanName, status, signal)
    ),
  ]);
  const favoritesPayload =
    favoritesResult.status === 'fulfilled' ? favoritesResult.value : null;
  const favorites = (favoritesPayload?.user?.favourites?.anime?.nodes ?? [])
    .map((node) => (node ? mapAniListMediaNodeToEntry(node) : null))
    .filter((entry): entry is AnimeEntry => Boolean(entry));
  const entries = new Map<string, AnimeEntry>();
  const statusMap: Record<string, WatchStatus> = {};
  for (const [index, result] of listResults.entries()) {
    if (result.status !== 'fulfilled') continue;
    for (const anime of result.value.entries) {
      entries.set(anime.id, anime);
      const status = toLocalWatchStatus(ANILIST_PUBLIC_LIST_STATUSES[index]);
      if (status) statusMap[anime.id] = status;
    }
  }
  const listEntries = Array.from(entries.values());
  const watching = listEntries.filter((entry) => statusMap[entry.id] === 'watching');
  const completed = listEntries.filter((entry) => statusMap[entry.id] === 'completed');
  const planToWatch = listEntries.filter((entry) => statusMap[entry.id] === 'planToWatch');
  const allEntries = Array.from(
    new Map([...favorites, ...listEntries].map((entry) => [entry.id, entry])).values()
  );

  const statuses = user.statistics?.anime?.statuses ?? [];
  const countFor = (key: string) =>
    statuses.find((s) => s.status === key)?.count ?? 0;

  return {
    provider: 'anilist',
    username: user.name,
    avatarUrl: user.avatar?.large || user.avatar?.medium || undefined,
    bannerUrl: user.bannerImage || undefined,
    about: user.about || undefined,
    stats: {
      completedCount: countFor('COMPLETED'),
      watchingCount: countFor('CURRENT'),
      planToWatchCount: countFor('PLANNING'),
      episodesWatched: user.statistics?.anime?.episodesWatched ?? 0,
      minutesWatched: user.statistics?.anime?.minutesWatched ?? 0,
      meanScore: user.statistics?.anime?.meanScore
        ? Math.round(user.statistics.anime.meanScore)
        : undefined,
      favoriteGenres: user.statistics?.anime?.genres ?? [],
    },
    entries: allEntries,
    favorites,
    watching,
    completed,
    planToWatch,
    statusMap,
    publicDataIncomplete:
      coreResult.hasErrors ||
      !favoritesPayload?.user ||
      favoritesPayload.hasErrors ||
      listResults.some(
        (result) =>
          result.status !== 'fulfilled' || result.value.hasErrors
      ),
  };
}

interface AniListUserPayload {
  id: number;
  name: string;
  about?: string | null;
  avatar?: { large?: string | null; medium?: string | null } | null;
  bannerImage?: string | null;
  favourites?: {
    anime?: { nodes?: Array<AniListMediaNode | null> | null } | null;
  } | null;
  mediaListCollection?: {
    lists?: Array<{
      name?: string | null;
      status?: string | null;
      entries?: Array<{
        score?: number | null;
        progress?: number | null;
        status?: string | null;
        media?: AniListMediaNode | null;
      } | null> | null;
    } | null> | null;
  } | null;
  statistics?: {
    anime?: {
      count?: number;
      meanScore?: number;
      minutesWatched?: number;
      episodesWatched?: number;
      genres?: Array<{ genre: string; count: number }>;
      statuses?: Array<{ status: string; count: number }>;
    } | null;
  } | null;
}

export async function fetchKitsuPublicProfile(
  username: string,
  signal?: AbortSignal
): Promise<ExternalUserProfile | null> {
  const cleanName = username.trim();
  if (!cleanName) return null;
  const res = await fetch(
    `https://kitsu.io/api/edge/users?filter[name]=${encodeURIComponent(cleanName)}`,
    {
      headers: { Accept: 'application/vnd.api+json' },
      signal,
    }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: Array<{
      id: string;
      attributes?: {
        name?: string;
        about?: string | null;
        avatar?: { large?: string; original?: string } | null;
        coverImage?: { large?: string; original?: string } | null;
      };
    }>;
  };
  const user = json.data?.[0];
  if (!user?.attributes) return null;

  return {
    provider: 'kitsu',
    username: user.attributes.name || cleanName,
    avatarUrl:
      user.attributes.avatar?.original ||
      user.attributes.avatar?.large ||
      undefined,
    bannerUrl:
      user.attributes.coverImage?.original ||
      user.attributes.coverImage?.large ||
      undefined,
    about: user.attributes.about || undefined,
    stats: {
      completedCount: 0,
      watchingCount: 0,
      planToWatchCount: 0,
      episodesWatched: 0,
      minutesWatched: 0,
    },
  };
}

export async function fetchMalPublicProfile(
  username: string,
  signal?: AbortSignal
): Promise<ExternalUserProfile | null> {
  const cleanName = username.trim();
  if (!cleanName) return null;
  const res = await fetch(
    `https://api.jikan.moe/v4/users/${encodeURIComponent(cleanName)}/full`,
    { signal }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    data?: {
      username?: string;
      about?: string | null;
      images?: { jpg?: { image_url?: string }; webp?: { image_url?: string } };
      statistics?: {
        anime?: {
          days_watched?: number;
          mean_score?: number;
          watching?: number;
          completed?: number;
          plan_to_watch?: number;
          episodes_watched?: number;
        };
      };
    };
  };
  const user = json.data;
  if (!user) return null;
  const animeStats = user.statistics?.anime;
  return {
    provider: 'mal',
    username: user.username || cleanName,
    avatarUrl:
      user.images?.webp?.image_url || user.images?.jpg?.image_url || undefined,
    about: user.about || undefined,
    stats: {
      completedCount: animeStats?.completed ?? 0,
      watchingCount: animeStats?.watching ?? 0,
      planToWatchCount: animeStats?.plan_to_watch ?? 0,
      episodesWatched: animeStats?.episodes_watched ?? 0,
      minutesWatched: Math.round((animeStats?.days_watched ?? 0) * 24 * 60),
      meanScore: animeStats?.mean_score
        ? Math.round(animeStats.mean_score * 10)
        : undefined,
    },
  };
}
