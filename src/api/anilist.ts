import type { AnimeEntry, ArtTheme, EpisodeItem } from '../data/mockData';
import { filterHeroBannerItems, stripHtmlTags } from '../utils/catalog';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

export interface AniListMedia {
  id: number;
  format?: string | null;
  averageScore?: number | null;
  title: {
    romaji: string | null;
    english: string | null;
    native?: string | null;
  };
  coverImage: {
    extraLarge: string | null;
    large?: string | null;
  } | null;
  bannerImage: string | null;
  description: string | null;
  genres: string[] | null;
  episodes: number | null;
  duration: number | null;
  season?: string | null;
  seasonYear: number | null;
  source?: string | null;
  status?: string | null;
  trailer?: {
    id?: string | null;
    site?: string | null;
    thumbnail?: string | null;
  } | null;
  streamingEpisodes?: Array<{
    title?: string | null;
    thumbnail?: string | null;
    url?: string | null;
    site?: string | null;
  }> | null;
  externalLinks?: Array<{
    site?: string | null;
    url?: string | null;
  }> | null;
  studios: {
    nodes: Array<{ name: string }>;
  } | null;
  characters?: {
    edges: Array<{
      node: {
        name: { full: string | null };
        image?: { large?: string | null } | null;
      };
      voiceActors: Array<{
        name: { full: string | null };
        image?: { large?: string | null } | null;
      }>;
    }>;
  } | null;
  staff?: {
    edges: Array<{
      role: string | null;
      node: { name: { full: string | null } };
    }>;
  } | null;
  relations?: {
    edges: Array<{
      relationType?: string | null;
      node: {
        id: number;
        type?: string | null;
        title?: {
          romaji?: string | null;
          english?: string | null;
          native?: string | null;
        } | null;
        coverImage?: {
          extraLarge?: string | null;
          large?: string | null;
        } | null;
        genres?: string[] | null;
      } | null;
    }>;
  } | null;
}

const TRENDING_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(sort: TRENDING_DESC, type: ANIME, isAdult: false) {
        id
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const MOVIES_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(sort: POPULARITY_DESC, type: ANIME, format: MOVIE, isAdult: false) {
        id
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const SEARCH_QUERY = `
  query ($search: String, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(search: $search, sort: POPULARITY_DESC, type: ANIME, isAdult: false) {
        id
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const DETAIL_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      id
      format
      averageScore
      title { romaji english native }
      coverImage { extraLarge large }
      bannerImage
      description
      genres
      episodes
      duration
      season
      seasonYear
      source
      status
      trailer { id site thumbnail }
      streamingEpisodes { title thumbnail url site }
      externalLinks { site url }
      studios(isMain: true) { nodes { name } }
      characters(sort: ROLE, perPage: 10) {
        edges {
          node {
            name { full }
            image { large }
          }
          voiceActors(language: JAPANESE, sort: RELEVANCE) {
            name { full }
            image { large }
          }
        }
      }
      staff(sort: RELEVANCE, perPage: 8) {
        edges {
          role
          node { name { full } }
        }
      }
      relations {
        edges {
          relationType
          node {
            id
            type
            title { romaji english native }
            coverImage { extraLarge large }
            genres
          }
        }
      }
    }
  }
`;

const THEME_PALETTES: ArtTheme[] = [
  { from: '#050A1F', via: '#0E1F47', to: '#000000', accent: '#0A84FF', motif: 'portal' },
  { from: '#241008', via: '#3B190C', to: '#000000', accent: '#F97316', motif: 'titan' },
  { from: '#081D1A', via: '#103531', to: '#000000', accent: '#34D399', motif: 'aurora' },
  { from: '#22090F', via: '#38111B', to: '#000000', accent: '#E11D48', motif: 'crown' },
  { from: '#160B29', via: '#271447', to: '#000000', accent: '#A855F7', motif: 'eclipse' },
  { from: '#081E24', via: '#113A44', to: '#000000', accent: '#38BDF8', motif: 'blades' },
];

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function mapAniListMediaToAnimeEntry(
  media: AniListMedia,
  index: number = 0
): AnimeEntry {
  const title = media.title.english || media.title.romaji || `Anime #${media.id}`;
  const genres = media.genres?.length ? media.genres : ['Anime', 'Action'];
  const primaryGenre = genres[0] || 'Anime';
  const studio = media.studios?.nodes?.[0]?.name || 'Japanese Animation Studio';
  const year = media.seasonYear ? String(media.seasonYear) : '2025';
  const cleanDescription =
    stripHtmlTags(media.description) ||
    `${title} streams in remastered Dolby Vision and Spatial Audio.`;
  const theme = THEME_PALETTES[index % THEME_PALETTES.length];
  const isMovie = media.format === 'MOVIE';
  const totalEpisodes = media.episodes || (isMovie ? 1 : 12);
  const episodeCount = isMovie ? 1 : Math.min(Math.max(totalEpisodes, 1), 12);
  const durationMinutes = media.duration || (isMovie ? 108 : 24);
  const durationLabel = `${durationMinutes}m`;
  const backdropUrl = media.bannerImage || media.coverImage?.extraLarge || undefined;

  const MOCK_EPISODE_TITLES = [
    'The Awakening',
    'Shadows in the District',
    'A Quiet Promise',
    'Beyond the Wall',
    'Echoes of Yesterday',
    'Fractured Light',
    'Threshold',
    'The Crimson Signal',
    'Convergence',
    'Edge of Dawn',
    'Unbroken',
    'Final Horizon',
  ];

  const streamingEps = (media.streamingEpisodes ?? []).filter(
    (se) => se?.title || se?.thumbnail
  );

  const episodes: EpisodeItem[] = Array.from({ length: episodeCount }, (_, idx) => {
    const streamEp = streamingEps[idx];
    const cleanedStreamTitle = streamEp?.title
      ? streamEp.title.replace(/^Episode\s+\d+\s*[-–:]\s*/i, '').trim()
      : '';

    return {
      number: idx + 1,
      title: isMovie
        ? title
        : cleanedStreamTitle || MOCK_EPISODE_TITLES[idx % MOCK_EPISODE_TITLES.length],
      duration: durationLabel,
      description: cleanDescription,
      imageUrl: streamEp?.thumbnail || backdropUrl,
      artTheme: theme,
    };
  });

  const castFromApi =
    media.characters?.edges
      ?.filter((edge) => edge.node?.name?.full)
      .slice(0, 10)
      .map((edge, idx) => {
        const actorName = edge.voiceActors?.[0]?.name?.full || 'Japanese Cast';
        const actorImage =
          edge.voiceActors?.[0]?.image?.large || edge.node?.image?.large || undefined;
        const characterName = edge.node.name.full || 'Main Cast';
        return {
          id: `anilist-cast-${media.id}-${idx}`,
          initials: computeInitials(actorName),
          name: actorName,
          character: characterName,
          imageUrl: actorImage,
        };
      }) ?? [];

  const cast =
    castFromApi.length > 0
      ? castFromApi
      : [
          { id: `c1-${media.id}`, initials: 'TB', name: 'Lead Voice Cast', character: 'Protagonist' },
          { id: `c2-${media.id}`, initials: 'GN', name: 'Supporting Cast', character: 'Ally' },
          { id: `c3-${media.id}`, initials: 'HM', name: studio.slice(0, 2).toUpperCase(), character: 'Direction' },
        ];

  const staffEdges = media.staff?.edges ?? [];
  const directorEdge = staffEdges.find((e) =>
    e.role?.toLowerCase().includes('director')
  );
  const writerEdge = staffEdges.find(
    (e) =>
      e.role?.toLowerCase().includes('creator') ||
      e.role?.toLowerCase().includes('story') ||
      e.role?.toLowerCase().includes('script') ||
      e.role?.toLowerCase().includes('series composition')
  );

  const trailers = [
    {
      id: `trailer-main-${media.id}`,
      title: `${title} — Official Trailer`,
      duration: '1:45',
      thumbnailUrl:
        media.trailer?.thumbnail ||
        (media.trailer?.site === 'youtube' && media.trailer?.id
          ? `https://img.youtube.com/vi/${media.trailer.id}/hqdefault.jpg`
          : backdropUrl),
      url:
        media.trailer?.site === 'youtube' && media.trailer?.id
          ? `https://www.youtube.com/watch?v=${media.trailer.id}`
          : undefined,
    },
    {
      id: `trailer-teaser-${media.id}`,
      title: 'Season Teaser PV',
      duration: '1:12',
      thumbnailUrl: backdropUrl,
    },
    {
      id: `trailer-preview-${media.id}`,
      title: 'Character Spotlight',
      duration: '0:58',
      thumbnailUrl: media.coverImage?.extraLarge || backdropUrl,
    },
  ];

  const relatedItems =
    media.relations?.edges
      ?.filter((edge) => edge.node?.type === 'ANIME' && edge.node?.id)
      .slice(0, 8)
      .map((edge) => ({
        id: String(edge.node!.id),
        title:
          edge.node!.title?.english ||
          edge.node!.title?.romaji ||
          `Anime #${edge.node!.id}`,
        nativeTitle: edge.node!.title?.native || undefined,
        posterUrl:
          edge.node!.coverImage?.extraLarge ||
          edge.node!.coverImage?.large ||
          undefined,
        genre: edge.node!.genres?.[0] || primaryGenre,
        relationType: edge.relationType || undefined,
      })) ?? [];

  const externalLinks =
    media.externalLinks
      ?.filter((l) => l?.site && l?.url)
      .map((l) => ({ site: l.site!, url: l.url! })) ?? [];

  return {
    id: String(media.id),
    title,
    subtitle: media.title.native || undefined,
    nativeTitle: media.title.native || undefined,
    logoTitle: title.toUpperCase(),
    mediaFormat: isMovie ? 'MOVIE' : 'TV',
    rawFormat: media.format || (isMovie ? 'MOVIE' : 'TV'),
    averageScore: media.averageScore ?? undefined,
    director: directorEdge?.node?.name?.full || undefined,
    writer: writerEdge?.node?.name?.full || undefined,
    genre: primaryGenre,
    genres,
    categoryLabel: `${isMovie ? 'Movie' : 'TV Show'} • ${genres.slice(0, 2).join(' • ')}`,
    releaseYear: year,
    season: media.season || undefined,
    source: media.source || undefined,
    status: media.status || undefined,
    totalEpisodes,
    episodeDurationMinutes: durationMinutes,
    rating: isMovie ? 'PG-13' : media.genres?.includes('Psychological') || media.genres?.includes('Horror') ? 'R - 17+' : 'TV-14',
    studio,
    regionOfOrigin: 'Japan',
    copyright: `© ${year} ${studio} / AniList Production Partners. All Rights Reserved.`,
    badges: ['HD', 'SUB', 'DUB', 'CC', 'DOLBY VISION', 'DOLBY ATMOS'],
    synopsis: cleanDescription,
    posterUrl: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
    bannerImage: media.bannerImage || undefined,
    heroUrl: backdropUrl,
    artTheme: theme,
    isAppleTvOriginal: index % 2 === 0,
    storePrice: '$19.99',
    storeRentPrice: '$3.99',
    seasons: [
      {
        seasonNumber: 1,
        label: isMovie ? 'Feature Film' : 'Season 1',
        episodes,
      },
    ],
    trailers,
    relatedIds: relatedItems.map((r) => r.id),
    relatedItems,
    externalLinks,
    cast,
  };
}

async function runAniListQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`AniList API returned HTTP ${response.status}`);
  }

  const json = (await response.json()) as {
    data?: T;
    errors?: Array<{ message: string }>;
  };

  if (json.errors?.length || !json.data) {
    throw new Error(json.errors?.[0]?.message || 'AniList API returned empty data');
  }

  return json.data;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const TRENDING_CACHE_KEY = 'anilist_trending_v3';
const MOVIES_CACHE_KEY = 'anilist_movies_v1';

let trendingCache: { timestamp: number; data: AnimeEntry[] } | null = null;
let moviesCache: { timestamp: number; data: AnimeEntry[] } | null = null;
const detailCache = new Map<number, AnimeEntry>();
const searchCache = new Map<string, AnimeEntry[]>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function readSessionList(key: string): AnimeEntry[] | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { timestamp: number; data: AnimeEntry[] };
    if (Date.now() - parsed.timestamp < CACHE_TTL_MS && Array.isArray(parsed.data)) {
      return parsed.data;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeSessionList(key: string, entries: AnimeEntry[]) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ timestamp: Date.now(), data: entries })
    );
  } catch {
    // Ignore storage errors
  }
}

export async function fetchTrendingAnime(
  perPage: number = 10,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  if (trendingCache && Date.now() - trendingCache.timestamp < CACHE_TTL_MS) {
    return trendingCache.data.slice(0, perPage);
  }

  const sessionData = readSessionList(TRENDING_CACHE_KEY);
  if (sessionData && sessionData.length > 0) {
    trendingCache = { timestamp: Date.now(), data: sessionData };
    return sessionData.slice(0, perPage);
  }

  const key = `trending:${perPage}`;
  const existing = inFlightRequests.get(key) as Promise<AnimeEntry[]> | undefined;
  if (existing) {
    return existing;
  }

  const request = (async () => {
    try {
      const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
        TRENDING_QUERY,
        { page: 1, perPage },
        signal
      );

      const entries = (data.Page?.media ?? []).map((media, idx) =>
        mapAniListMediaToAnimeEntry(media, idx)
      );

      const wired = entries.map((entry, idx) => ({
        ...entry,
        relatedIds: entries
          .filter((_, rIdx) => rIdx !== idx)
          .slice(0, 4)
          .map((rel) => rel.id),
      }));

      trendingCache = { timestamp: Date.now(), data: wired };
      writeSessionList(TRENDING_CACHE_KEY, wired);
      return wired;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, request);
  return request;
}

export async function fetchHeroTrendingAnime(
  limit: number = 5,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const entries = await fetchTrendingAnime(Math.max(15, limit * 3), signal);
  return filterHeroBannerItems(entries, limit);
}

export async function fetchAnimeMovies(
  perPage: number = 15,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  if (moviesCache && Date.now() - moviesCache.timestamp < CACHE_TTL_MS) {
    return moviesCache.data.slice(0, perPage);
  }

  const sessionData = readSessionList(MOVIES_CACHE_KEY);
  if (sessionData && sessionData.length > 0) {
    moviesCache = { timestamp: Date.now(), data: sessionData };
    return sessionData.slice(0, perPage);
  }

  const key = `movies:${perPage}`;
  const existing = inFlightRequests.get(key) as Promise<AnimeEntry[]> | undefined;
  if (existing) {
    return existing;
  }

  const request = (async () => {
    try {
      const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
        MOVIES_QUERY,
        { page: 1, perPage },
        signal
      );

      const entries = (data.Page?.media ?? []).map((media, idx) =>
        mapAniListMediaToAnimeEntry(media, idx)
      );

      moviesCache = { timestamp: Date.now(), data: entries };
      writeSessionList(MOVIES_CACHE_KEY, entries);
      return entries;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, request);
  return request;
}

export async function searchAnime(
  search: string,
  perPage: number = 15,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const trimmed = search.trim();
  if (!trimmed) {
    return fetchTrendingAnime(perPage, signal);
  }

  const cacheKey = `${trimmed.toLowerCase()}:${perPage}`;
  const cached = searchCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
    SEARCH_QUERY,
    { search: trimmed, page: 1, perPage },
    signal
  );

  const mapped = (data.Page?.media ?? []).map((media, idx) =>
    mapAniListMediaToAnimeEntry(media, idx)
  );
  searchCache.set(cacheKey, mapped);
  return mapped;
}

export async function fetchAnimeById(
  id: number,
  signal?: AbortSignal
): Promise<AnimeEntry> {
  const cached = detailCache.get(id);
  if (cached) {
    return cached;
  }

  const key = `detail:${id}`;
  const existing = inFlightRequests.get(key) as Promise<AnimeEntry> | undefined;
  if (existing) {
    return existing;
  }

  const request = (async () => {
    try {
      const data = await runAniListQuery<{ Media: AniListMedia }>(
        DETAIL_QUERY,
        { id },
        signal
      );

      const mapped = mapAniListMediaToAnimeEntry(data.Media, 0);
      detailCache.set(id, mapped);
      return mapped;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, request);
  return request;
}

export interface AiringScheduleEntry {
  id: number;
  airingAt: number;
  episode: number;
  anime: AnimeEntry;
}

const AIRING_SCHEDULE_QUERY = `
  query ($airingAtGreater: Int, $airingAtLesser: Int, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      airingSchedules(
        airingAt_greater: $airingAtGreater
        airingAt_lesser: $airingAtLesser
        sort: TIME
      ) {
        id
        airingAt
        episode
        media {
          id
          format
          averageScore
          status
          title { romaji english native }
          coverImage { extraLarge large }
          bannerImage
          description
          genres
          episodes
          duration
          seasonYear
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  }
`;

const SIMULCASTS_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(sort: POPULARITY_DESC, status: RELEASING, type: ANIME, isAdult: false) {
        id
        format
        averageScore
        status
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const BROWSE_QUERY = `
  query (
    $search: String
    $genre: String
    $format: MediaFormat
    $status: MediaStatus
    $sort: [MediaSort]
    $page: Int
    $perPage: Int
  ) {
    Page(page: $page, perPage: $perPage) {
      media(
        search: $search
        genre: $genre
        format: $format
        status: $status
        sort: $sort
        type: ANIME
        isAdult: false
      ) {
        id
        format
        averageScore
        status
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const SCHEDULE_CACHE_KEY = 'anilist_schedule_v1';
const SIMULCASTS_CACHE_KEY = 'anilist_simulcasts_v1';
let scheduleCache: { timestamp: number; data: AiringScheduleEntry[] } | null = null;
let simulcastsCache: { timestamp: number; data: AnimeEntry[] } | null = null;

export async function fetchAiringSchedule(
  daysAhead: number = 7,
  signal?: AbortSignal
): Promise<AiringScheduleEntry[]> {
  if (scheduleCache && Date.now() - scheduleCache.timestamp < CACHE_TTL_MS) {
    return scheduleCache.data;
  }

  try {
    const raw = sessionStorage.getItem(SCHEDULE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        timestamp: number;
        data: AiringScheduleEntry[];
      };
      if (
        Date.now() - parsed.timestamp < CACHE_TTL_MS &&
        Array.isArray(parsed.data) &&
        parsed.data.length > 0
      ) {
        scheduleCache = parsed;
        return parsed.data;
      }
    }
  } catch {
    // Ignore session storage errors
  }

  const now = new Date();
  const startOfTodaySec = Math.floor(
    new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000
  );
  const endWindowSec = startOfTodaySec + daysAhead * 86400;

  const [page1, page2] = await Promise.all([
    runAniListQuery<{
      Page: {
        airingSchedules: Array<{
          id: number;
          airingAt: number;
          episode: number;
          media: (AniListMedia & { isAdult?: boolean }) | null;
        }>;
      };
    }>(
      AIRING_SCHEDULE_QUERY,
      {
        airingAtGreater: startOfTodaySec,
        airingAtLesser: endWindowSec,
        page: 1,
        perPage: 50,
      },
      signal
    ),
    runAniListQuery<{
      Page: {
        airingSchedules: Array<{
          id: number;
          airingAt: number;
          episode: number;
          media: (AniListMedia & { isAdult?: boolean }) | null;
        }>;
      };
    }>(
      AIRING_SCHEDULE_QUERY,
      {
        airingAtGreater: startOfTodaySec,
        airingAtLesser: endWindowSec,
        page: 2,
        perPage: 50,
      },
      signal
    ).catch(() => ({ Page: { airingSchedules: [] } })),
  ]);

  const combined = [
    ...(page1.Page?.airingSchedules ?? []),
    ...(page2.Page?.airingSchedules ?? []),
  ];

  const mapped: AiringScheduleEntry[] = combined
    .filter((item) => item?.media && item.media.id)
    .map((item, idx) => ({
      id: item.id,
      airingAt: item.airingAt,
      episode: item.episode,
      anime: mapAniListMediaToAnimeEntry(item.media!, idx),
    }));

  scheduleCache = { timestamp: Date.now(), data: mapped };
  try {
    sessionStorage.setItem(SCHEDULE_CACHE_KEY, JSON.stringify(scheduleCache));
  } catch {
    // Ignore storage errors
  }
  return mapped;
}

export async function fetchSimulcasts(
  perPage: number = 15,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  if (simulcastsCache && Date.now() - simulcastsCache.timestamp < CACHE_TTL_MS) {
    return simulcastsCache.data.slice(0, perPage);
  }

  const sessionData = readSessionList(SIMULCASTS_CACHE_KEY);
  if (sessionData && sessionData.length > 0) {
    simulcastsCache = { timestamp: Date.now(), data: sessionData };
    return sessionData.slice(0, perPage);
  }

  const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
    SIMULCASTS_QUERY,
    { page: 1, perPage },
    signal
  );

  const entries = (data.Page?.media ?? []).map((media, idx) =>
    mapAniListMediaToAnimeEntry(media, idx)
  );
  simulcastsCache = { timestamp: Date.now(), data: entries };
  writeSessionList(SIMULCASTS_CACHE_KEY, entries);
  return entries;
}

export async function browseAniListAnime(
  params: {
    search?: string;
    genre?: string;
    format?: string;
    status?: string;
    sort?: 'POPULARITY' | 'SCORE' | 'YEAR' | 'TITLE';
    page?: number;
    perPage?: number;
  },
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const sortMap: Record<string, string[]> = {
    POPULARITY: ['POPULARITY_DESC'],
    SCORE: ['SCORE_DESC'],
    YEAR: ['START_DATE_DESC'],
    TITLE: ['TITLE_ENGLISH'],
  };

  const variables: Record<string, unknown> = {
    page: params.page ?? 1,
    perPage: params.perPage ?? 24,
    sort: sortMap[params.sort ?? 'POPULARITY'] ?? ['POPULARITY_DESC'],
  };

  if (params.search?.trim()) {
    variables.search = params.search.trim();
  }
  if (params.genre && params.genre !== 'All') {
    variables.genre = params.genre;
  }
  if (params.format && params.format !== 'ALL') {
    variables.format = params.format;
  }
  if (params.status && params.status !== 'ALL') {
    variables.status = params.status;
  }

  const cacheKey = JSON.stringify(variables);
  const cached = searchCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
    BROWSE_QUERY,
    variables,
    signal
  );

  const mapped = (data.Page?.media ?? []).map((media, idx) =>
    mapAniListMediaToAnimeEntry(media, idx)
  );
  searchCache.set(cacheKey, mapped);
  return mapped;
}

