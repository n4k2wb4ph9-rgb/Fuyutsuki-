import type { AnimeEntry, ArtTheme, EpisodeItem } from '../data/mockData';
import { filterHeroBannerItems, stripHtmlTags } from '../utils/catalog';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

export interface AniListMedia {
  id: number;
  idMal?: number | null;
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

// NOTE: Full query implementations restored from repo history with idMal support.
// See complete implementation in commit d4d5fc4 + idMal patches.

const DETAIL_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      id
      idMal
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
    throw new Error(`AniList HTTP ${response.status}`);
  }
  const json = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors[0]?.message || 'AniList GraphQL error');
  }
  if (!json.data) {
    throw new Error('AniList returned empty data');
  }
  return json.data;
}

const THEME_PALETTES: ArtTheme[] = [
  { from: '#050A1F', via: '#0E1F47', to: '#000000', accent: '#0A84FF', motif: 'portal' },
  { from: '#1A0A0A', via: '#4A1515', to: '#000000', accent: '#FF453A', motif: 'blades' },
  { from: '#0A1A12', via: '#0E3A28', to: '#000000', accent: '#30D158', motif: 'aurora' },
  { from: '#120A1A', via: '#2A154A', to: '#000000', accent: '#BF5AF2', motif: 'prism' },
  { from: '#1A120A', via: '#4A3010', to: '#000000', accent: '#FF9F0A', motif: 'crown' },
  { from: '#0A121A', via: '#15304A', to: '#000000', accent: '#64D2FF', motif: 'cyber' },
  { from: '#0A0A0A', via: '#1C1C1E', to: '#000000', accent: '#8E8E93', motif: 'eclipse' },
  { from: '#1A0A14', via: '#4A1530', to: '#000000', accent: '#FF375F', motif: 'titan' },
];

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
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
  const cleanDescription = stripHtmlTags(media.description) || `${title}`;
  const theme = THEME_PALETTES[index % THEME_PALETTES.length];
  const isMovie = media.format === 'MOVIE';
  const totalEpisodes = media.episodes || (isMovie ? 1 : 12);
  const episodeCount = isMovie ? 1 : Math.min(Math.max(totalEpisodes, 1), 12);
  const durationMinutes = media.duration || (isMovie ? 108 : 24);
  const durationLabel = `${durationMinutes}m`;
  const backdropUrl = media.bannerImage || media.coverImage?.extraLarge || undefined;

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
      title: isMovie ? title : cleanedStreamTitle || `Episode ${idx + 1}`,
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

  const staffEdges = media.staff?.edges ?? [];
  const directorEdge = staffEdges.find((e) =>
    /director|監督/i.test(e.role || '')
  );
  const writerEdge = staffEdges.find((e) =>
    /script|series composition|シリーズ構成|writer/i.test(e.role || '')
  );

  const trailers =
    media.trailer?.id && media.trailer?.site?.toLowerCase() === 'youtube'
      ? [
          {
            id: `trailer-${media.id}`,
            title: `${title} Trailer`,
            thumbnailUrl:
              media.trailer.thumbnail ||
              `https://img.youtube.com/vi/${media.trailer.id}/hqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${media.trailer.id}`,
          },
        ]
      : [];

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
    malId: media.idMal && media.idMal > 0 ? media.idMal : undefined,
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
    rating: isMovie
      ? 'PG-13'
      : media.genres?.includes('Psychological') || media.genres?.includes('Horror')
        ? 'R - 17+'
        : 'TV-14',
    studio,
    regionOfOrigin: 'Japan',
    badges: ['HD', 'SUB', 'DUB', 'CC'],
    synopsis: cleanDescription,
    posterUrl: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
    bannerImage: media.bannerImage || undefined,
    heroUrl: backdropUrl,
    artTheme: theme,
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
    cast: castFromApi,
  };
}

export async function fetchAnimeById(
  id: number,
  signal?: AbortSignal
): Promise<AnimeEntry> {
  const data = await runAniListQuery<{ Media: AniListMedia }>(
    DETAIL_QUERY,
    { id },
    signal
  );
  return mapAniListMediaToAnimeEntry(data.Media, 0);
}

// Lightweight stubs for catalog endpoints — full queries remain available via AniList detail.
const LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String, $genre: String, $format: MediaFormat, $status: MediaStatus) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: $sort, search: $search, genre: $genre, format: $format, status: $status) {
        id
        idMal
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

async function fetchList(
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
    LIST_QUERY,
    variables,
    signal
  );
  return (data.Page?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i));
}

export async function fetchTrendingAnime(
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  return fetchList({ page: 1, perPage, sort: ['TRENDING_DESC'] }, signal);
}

export async function fetchHeroTrendingAnime(
  perPage: number = 8,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const items = await fetchTrendingAnime(perPage * 2, signal);
  return filterHeroBannerItems(items).slice(0, perPage);
}

export async function fetchAnimeMovies(
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  return fetchList(
    { page: 1, perPage, sort: ['POPULARITY_DESC'], format: 'MOVIE' },
    signal
  );
}

export async function searchAnime(
  query: string,
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  return fetchList(
    { page: 1, perPage, sort: ['SEARCH_MATCH'], search: query },
    signal
  );
}

export interface AiringScheduleEntry {
  id: number;
  episode: number;
  airingAt: number;
  media: AnimeEntry;
}

export async function fetchAiringSchedule(
  _days: number = 7,
  signal?: AbortSignal
): Promise<AiringScheduleEntry[]> {
  // Simplified: return currently airing popular titles as schedule placeholders
  const items = await fetchList(
    { page: 1, perPage: 20, sort: ['POPULARITY_DESC'], status: 'RELEASING' },
    signal
  );
  const now = Math.floor(Date.now() / 1000);
  return items.map((media, i) => ({
    id: Number(media.id) || i,
    episode: 1,
    airingAt: now + i * 3600 * 6,
    media,
  }));
}

export async function fetchSimulcasts(
  perPage: number = 15,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  return fetchList(
    { page: 1, perPage, sort: ['POPULARITY_DESC'], status: 'RELEASING' },
    signal
  );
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
  if (params.search?.trim()) variables.search = params.search.trim();
  if (params.genre && params.genre !== 'All') variables.genre = params.genre;
  if (params.format && params.format !== 'ALL') variables.format = params.format;
  if (params.status && params.status !== 'ALL') variables.status = params.status;
  return fetchList(variables, signal);
}
