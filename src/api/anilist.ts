import type { AnimeEntry, ArtTheme, CastMember, EpisodeItem } from '../types/anime';
import { filterHeroBannerItems, stripHtmlTags } from '../utils/catalog';
import { parseSeasonDescriptor } from '../utils/seasonNumber';
import { isLiveActionOrNonAnime, isUnreleasedStatus } from '../utils/seasonMedia';
import { extractWhitelistedAdvisoryTags } from '../utils/playerMetadata';
import {
  computePersonInitials,
  deriveWorkSubtitle,
  isAniListPlaceholderImage,
  mergeDetailCastAndCrew,
  normalizeStaffRoleLabel,
  type ActorFilmographyItem,
  type StaffProfileData,
} from '../utils/castFilmography';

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
    color?: string | null;
  } | null;
  bannerImage: string | null;
  description: string | null;
  genres: string[] | null;
  tags?: Array<{
    name?: string | null;
    rank?: number | null;
    category?: string | null;
    isMediaSpoiler?: boolean | null;
  }> | null;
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
        id?: number | null;
        name: { full: string | null };
        image?: { large?: string | null } | null;
      }>;
    }>;
  } | null;
  staff?: {
    edges: Array<{
      role: string | null;
      node: {
        id?: number | null;
        name: { full: string | null };
        image?: { large?: string | null } | null;
      };
    }>;
  } | null;
  relations?: {
    edges: Array<{
      relationType?: string | null;
      node: {
        id: number;
        idMal?: number | null;
        type?: string | null;
        format?: string | null;
        title?: {
          romaji?: string | null;
          english?: string | null;
          native?: string | null;
        } | null;
        coverImage?: {
          extraLarge?: string | null;
          large?: string | null;
        } | null;
        bannerImage?: string | null;
        genres?: string[] | null;
        episodes?: number | null;
        duration?: number | null;
        seasonYear?: number | null;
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
      coverImage { extraLarge large color }
      bannerImage
      description
      genres
      tags { name rank category isMediaSpoiler }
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
      characters(sort: ROLE, perPage: 18) {
        edges {
          node {
            name { full }
            image { large }
          }
          voiceActors(language: JAPANESE, sort: RELEVANCE) {
            id
            name { full }
            image { large }
          }
        }
      }
      staff(sort: RELEVANCE, perPage: 10) {
        edges {
          role
          node {
            id
            name { full }
            image { large }
          }
        }
      }
      relations {
        edges {
          relationType
          node {
            id
            idMal
            type
            format
            title { romaji english native }
            coverImage { extraLarge large }
            bannerImage
            genres
            episodes
            duration
            seasonYear
          }
        }
      }
    }
  }
`;

class AniListHttpError extends Error {
  status: number;
  constructor(status: number) {
    super(`AniList HTTP ${status}`);
    this.status = status;
  }
}

async function runAniListQueryOnce<T>(
  endpoint: string,
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (!response.ok) {
    throw new AniListHttpError(response.status);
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

const inFlightClientAniListQueries = new Map<string, Promise<unknown>>();

async function runAniListQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const canCoalesce = !signal;
  const cacheKey = canCoalesce ? `${query}::${JSON.stringify(variables)}` : '';
  if (canCoalesce) {
    const existing = inFlightClientAniListQueries.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const exec = (async (): Promise<T> => {
    const endpoints = ['/api/anilist/graphql', ANILIST_ENDPOINT];
    let lastError: unknown;
    for (const endpoint of endpoints) {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        try {
          return await runAniListQueryOnce<T>(endpoint, query, variables, signal);
        } catch (err) {
          lastError = err;
          if (signal?.aborted) throw err;
          if (err instanceof AniListHttpError && (err.status === 429 || err.status === 400)) {
            if (err.status === 429 && attempt === 0) {
              await new Promise((r) => setTimeout(r, 900));
              continue;
            }
            // Do not hammer direct https://graphql.anilist.co (CORS-blocked in browsers)
            // when the same-origin proxy already reached AniList and got 400/429.
            throw err;
          }
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error('AniList request failed');
  })();

  if (canCoalesce) {
    inFlightClientAniListQueries.set(cacheKey, exec);
    void exec.finally(() => {
      inFlightClientAniListQueries.delete(cacheKey);
    });
  }

  return exec;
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
  const unreleased = isUnreleasedStatus(media.status);
  const totalEpisodes = media.episodes != null ? media.episodes : (isMovie ? 1 : undefined);
  const episodeCount = unreleased
    ? 0
    : isMovie
      ? 1
      : totalEpisodes && totalEpisodes > 0
        ? Math.min(totalEpisodes, 24)
        : 12;
  const durationMinutes = media.duration || (isMovie ? 108 : unreleased ? 0 : 24);
  const durationLabel = durationMinutes > 0 ? `${durationMinutes}m` : 'TBA';
  const backdropUrl = media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || undefined;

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

  const voiceCastFromApi: CastMember[] =
    media.characters?.edges
      ?.filter((edge) => edge.node?.name?.full)
      .slice(0, 18)
      .map((edge, idx) => {
        const primaryActor = edge.voiceActors?.[0];
        const actorName = primaryActor?.name?.full || 'Japanese Cast';
        const rawImage = primaryActor?.image?.large || edge.node?.image?.large || undefined;
        const actorImage = isAniListPlaceholderImage(rawImage) ? undefined : rawImage;
        const characterName = edge.node.name.full || 'Main Cast';
        return {
          id: `anilist-cast-${media.id}-${idx}`,
          staffId: primaryActor?.id ?? undefined,
          initials: computePersonInitials(actorName),
          name: actorName,
          character: characterName,
          roleType: 'CAST',
          imageUrl: actorImage,
        };
      }) ?? [];

  const crewFromApi: CastMember[] =
    media.staff?.edges
      ?.filter((edge) => edge.node?.name?.full)
      .slice(0, 8)
      .map((edge, idx) => {
        const personName = edge.node.name.full || 'Staff';
        const rawImage = edge.node.image?.large || undefined;
        return {
          id: `anilist-crew-${media.id}-${idx}`,
          staffId: edge.node.id ?? undefined,
          initials: computePersonInitials(personName),
          name: personName,
          character: normalizeStaffRoleLabel(edge.role),
          roleType: 'CREW',
          imageUrl: isAniListPlaceholderImage(rawImage) ? undefined : rawImage,
        };
      }) ?? [];

  const castFromApi = mergeDetailCastAndCrew(voiceCastFromApi, crewFromApi);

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

  const animeEdges =
    media.relations?.edges?.filter((edge) => edge.node?.type === 'ANIME' && edge.node?.id) ?? [];

  const sortedAnimeEdges = [...animeEdges].sort((a, b) => {
    const rank = (rel?: string | null) =>
      rel === 'SEQUEL' ? 0 : rel === 'PREQUEL' ? 1 : 2;
    return rank(a.relationType) - rank(b.relationType);
  });

  const relatedItems = sortedAnimeEdges.map((edge) => ({
    id: String(edge.node!.id),
    anilistId: edge.node!.id,
    malId: edge.node!.idMal && edge.node!.idMal > 0 ? edge.node!.idMal : undefined,
    title:
      edge.node!.title?.english ||
      edge.node!.title?.romaji ||
      `Anime #${edge.node!.id}`,
    englishTitle: edge.node!.title?.english || undefined,
    romajiTitle: edge.node!.title?.romaji || undefined,
    nativeTitle: edge.node!.title?.native || undefined,
    posterUrl:
      edge.node!.coverImage?.extraLarge ||
      edge.node!.coverImage?.large ||
      undefined,
    bannerImage: edge.node!.bannerImage || undefined,
    genre: edge.node!.genres?.[0] || primaryGenre,
    relationType: edge.relationType || undefined,
    format: edge.node!.format || undefined,
    releaseYear: edge.node!.seasonYear ? String(edge.node!.seasonYear) : undefined,
    totalEpisodes: edge.node!.episodes ?? undefined,
    episodeDurationMinutes: edge.node!.duration ?? undefined,
  }));

  const externalLinks =
    media.externalLinks
      ?.filter((l) => l?.site && l?.url)
      .map((l) => ({ site: l.site!, url: l.url! })) ?? [];

  return {
    id: String(media.id),
    malId: media.idMal && media.idMal > 0 ? media.idMal : undefined,
    anilistId: media.id,
    title,
    englishTitle: media.title.english || undefined,
    romajiTitle: media.title.romaji || undefined,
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
    isUpcoming: unreleased || undefined,
    totalEpisodes: media.episodes != null ? media.episodes : undefined,
    episodeDurationMinutes: durationMinutes,
    contentAdvisories: extractWhitelistedAdvisoryTags(media.tags),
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
    anilistPoster: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
    bannerImage: media.bannerImage || undefined,
    heroUrl: backdropUrl,
    coverColor:
      media.coverImage?.color && /^#[0-9a-fA-F]{6}$/.test(media.coverImage.color)
        ? media.coverImage.color
        : undefined,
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

const animeDetailCache = new Map<number, AnimeEntry>();

export async function fetchAnimeById(
  id: number,
  signal?: AbortSignal,
  options?: { bypassCache?: boolean }
): Promise<AnimeEntry> {
  const cached = !options?.bypassCache ? animeDetailCache.get(id) : undefined;
  if (cached) {
    return cached;
  }
  const data = await runAniListQuery<{ Media: AniListMedia }>(
    DETAIL_QUERY,
    { id },
    signal
  );
  const mapped = mapAniListMediaToAnimeEntry(data.Media, 0);
  animeDetailCache.set(id, mapped);
  return mapped;
}

const MAL_CROSS_REFERENCE_QUERY = `
  query ($ids: [Int]) {
    Page(perPage: 50) {
      media(type: ANIME, idMal_in: $ids) {
        id idMal format averageScore
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage description genres episodes duration season seasonYear source status
        trailer { id site thumbnail }
        streamingEpisodes { title thumbnail url site }
        externalLinks { site url }
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

/** Resolve MAL ids to AniList artwork/detail links without using AniList as the upcoming feed. */
export async function fetchAnimeByMalIds(
  malIds: number[],
  signal?: AbortSignal,
): Promise<AnimeEntry[]> {
  const ids = [...new Set(malIds.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 50);
  if (!ids.length) return [];
  const data = await runAniListQuery<{ Page?: { media?: AniListMedia[] } }>(
    MAL_CROSS_REFERENCE_QUERY,
    { ids },
    signal,
  );
  return (data.Page?.media ?? []).map((media, index) => mapAniListMediaToAnimeEntry(media, index));
}

const MEDIA_STATUS_QUERY = `
  query ($id: Int!) {
    Media(id: $id, type: ANIME) {
      id
      idMal
      status
    }
  }
`;

export async function fetchAniListStatusById(
  id: number,
  signal?: AbortSignal,
): Promise<{ id: number; idMal?: number; status?: string } | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    const data = await runAniListQuery<{
      Media?: { id?: number; idMal?: number | null; status?: string | null };
    }>(MEDIA_STATUS_QUERY, { id }, signal);
    const media = data.Media;
    if (!media?.id) return null;
    return {
      id: media.id,
      idMal: media.idMal && media.idMal > 0 ? media.idMal : undefined,
      status: media.status || undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchSequelChain(
  startAnime: AnimeEntry,
  signal?: AbortSignal,
  maxHops: number = 8
): Promise<AnimeEntry[]> {
  const chain: AnimeEntry[] = [startAnime];
  if (startAnime.mediaFormat === 'MOVIE' || startAnime.rawFormat?.toUpperCase() === 'MOVIE') {
    return chain;
  }
  const visited = new Set<string>([startAnime.id]);
  const queue: Array<{ anime: AnimeEntry; depth: number }> = [{ anime: startAnime, depth: 0 }];

  while (queue.length) {
    if (signal?.aborted) break;
    const { anime: current, depth } = queue.shift()!;
    if (depth >= maxHops) continue;

    const sequelRelations = (current.relatedItems ?? [])
      .filter((rel) => {
        const format = (rel.format || '').trim().toUpperCase();
        // Franchise movies remain standalone titles; live-action/drama/non-anime entries are excluded.
        if (format === 'MOVIE') return false;
        if (isLiveActionOrNonAnime({ format: rel.format, title: rel.title })) return false;
        const descriptor = parseSeasonDescriptor(rel.title, depth + 2, format);
        const isSpecialEntry = descriptor.isSpecials || ['SPECIAL', 'OVA', 'OAD', 'ONA'].includes(format);
        return !visited.has(rel.id) && (rel.relationType === 'SEQUEL' || isSpecialEntry);
      })
      .sort((a, b) => {
        const aDescriptor = parseSeasonDescriptor(a.title, depth + 2, a.format);
        const bDescriptor = parseSeasonDescriptor(b.title, depth + 2, b.format);
        const aSeason = aDescriptor.isSpecials ? Number.MAX_SAFE_INTEGER : aDescriptor.seasonNumber;
        const bSeason = bDescriptor.isSpecials ? Number.MAX_SAFE_INTEGER : bDescriptor.seasonNumber;
        return aSeason - bSeason;
      });

    for (const relation of sequelRelations) {
      if (visited.has(relation.id)) continue;
      const id = Number(relation.anilistId ?? relation.id);
      if (!Number.isInteger(id) || id <= 0) continue;
      visited.add(relation.id);

      let entry: AnimeEntry;
      try {
        entry = await fetchAnimeById(id, signal);
      } catch {
        entry = {
          ...current,
          id: String(id),
          title: relation.title,
          englishTitle: relation.englishTitle,
          romajiTitle: relation.romajiTitle,
          nativeTitle: relation.nativeTitle,
          posterUrl: relation.posterUrl ?? '',
          anilistPoster: relation.posterUrl ?? undefined,
          anikuraPoster: undefined,
          anikuraBanner: undefined,
          artworkVariants: undefined,
          bannerImage: relation.bannerImage ?? '',
          heroUrl: relation.bannerImage || '',
          logoUrl: undefined,
          tmdbId: undefined,
          kitsuId: undefined,
          anikuraId: undefined,
          mediaFormat: relation.format === 'MOVIE' ? 'MOVIE' : 'TV',
          rawFormat: relation.format ?? current.rawFormat,
          releaseYear: relation.releaseYear ?? '',
          relatedItems: [],
        };
      }
      entry.id = String(id);
      entry.anilistId = id;
      entry.malId = relation.malId ?? entry.malId;
      entry.rawFormat = relation.format ?? entry.rawFormat;
      entry.isSpecials = parseSeasonDescriptor(relation.title, depth + 2, relation.format).isSpecials;
      chain.push(entry);
      queue.push({ anime: entry, depth: depth + 1 });
    }
  }

  return chain;
}

// Shared AniList media query for catalog endpoints.

/** Lean trending query — no relations (avoids complexity timeouts / empty heroes). */
const TRENDING_LEAN_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort]) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: $sort) {
        id
        idMal
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        description(asHtml: false)
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String, $genre: String, $format: MediaFormat, $status: MediaStatus) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: $sort, search: $search, genre: $genre, format: $format, status: $status) {
        id
        idMal
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
        relations {
          edges {
            relationType
            node {
              id
              idMal
              type
              format
              title { romaji english native }
              coverImage { extraLarge large }
              bannerImage
              genres
              episodes
              duration
              seasonYear
            }
          }
        }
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
  const pageSize = Math.min(Math.max(perPage, 1), 50);
  const attempt = async (sort: string[]) => {
    const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
      TRENDING_LEAN_QUERY,
      { page: 1, perPage: pageSize, sort },
      signal
    );
    return (data.Page?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i));
  };

  try {
    const trending = await attempt(['TRENDING_DESC']);
    if (trending.length > 0) return trending;
  } catch {
    /* fall through */
  }
  try {
    const popular = await attempt(['POPULARITY_DESC']);
    if (popular.length > 0) return popular;
  } catch {
    /* fall through */
  }
  // Last resort: heavier LIST_QUERY path
  try {
    return await fetchList({ page: 1, perPage: pageSize, sort: ['SCORE_DESC'] }, signal);
  } catch {
    return [];
  }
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


// Search-specific list query: do NOT force isAdult:false so obscure / 18+ titles still resolve.
const SEARCH_LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { total currentPage hasNextPage }
      media(type: ANIME, sort: $sort, search: $search) {
        id
        idMal
        format
        status
        averageScore
        isAdult
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        description(asHtml: false)
        genres
        episodes
        duration
        seasonYear
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

async function fetchSearchList(
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const data = await runAniListQuery<{ Page: { media: AniListMedia[] } }>(
    SEARCH_LIST_QUERY,
    variables,
    signal
  );
  return (data.Page?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i));
}

export async function searchAnime(
  query: string,
  perPage: number = 50,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (!clean) return [];

  const pageSize = Math.min(Math.max(perPage, 1), 50);
  const variants = Array.from(
    new Set(
      [
        clean,
        clean.replace(/^the\s+/i, '').trim(),
        // Strip punctuation that sometimes hurts fuzzy match
        clean.replace(/["'’:.!?]/g, ' ').replace(/\s+/g, ' ').trim(),
      ].filter((v) => v.length >= 1)
    )
  );

  const seen = new Set<string>();
  const merged: AnimeEntry[] = [];

  const pushAll = (items: AnimeEntry[]) => {
    for (const item of items) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
  };

  // Start with the exact query; only request alternate spellings when it
  // produces too few matches to avoid extra round trips on normal searches.
  const primaryResults = await fetchSearchList(
    { page: 1, perPage: pageSize, sort: ['SEARCH_MATCH'], search: variants[0] },
    signal
  ).catch(() => [] as AnimeEntry[]);
  pushAll(primaryResults);

  if (merged.length < 5 && variants.length > 1 && !signal?.aborted) {
    const variantResults = await Promise.all(
      variants.slice(1).map((variant) =>
        fetchSearchList(
          { page: 1, perPage: pageSize, sort: ['SEARCH_MATCH'], search: variant },
          signal
        ).catch(() => [] as AnimeEntry[])
      )
    );
    for (const items of variantResults) pushAll(items);
  }

  // Popularity fallback when still thin
  if (merged.length < 5 && !signal?.aborted) {
    try {
      const extra = await fetchSearchList(
        {
          page: 1,
          perPage: pageSize,
          sort: ['POPULARITY_DESC'],
          search: variants[0],
        },
        signal
      );
      pushAll(extra);
    } catch {
      /* ignore */
    }
  }

  return merged;
}

export interface AiringScheduleEntry {
  id: number;
  episode: number;
  airingAt: number;
  media: AnimeEntry;
}

const AIRING_SCHEDULE_QUERY = `
  query ($page: Int, $perPage: Int, $airingAtGreater: Int, $airingAtLesser: Int) {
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
          idMal
          format
          averageScore
          title { romaji english native }
          coverImage { extraLarge large color }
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

export async function fetchAiringSchedule(
  days: number = 7,
  signal?: AbortSignal
): Promise<AiringScheduleEntry[]> {
  const dayCount = Number.isFinite(days) ? Math.max(1, Math.min(30, Math.floor(days))) : 7;
  const now = Math.floor(Date.now() / 1000);
  const lesser = now + dayCount * 24 * 60 * 60;
  const perPage = 50;
  const maxPages = 4;
  const entries: AiringScheduleEntry[] = [];

  for (let page = 1; page <= maxPages; page += 1) {
    if (signal?.aborted) break;
    const data = await runAniListQuery<{
      Page?: {
        airingSchedules?: Array<{
          id: number;
          airingAt: number;
          episode: number;
          media: AniListMedia | null;
        }> | null;
      };
    }>(
      AIRING_SCHEDULE_QUERY,
      { page, perPage, airingAtGreater: now - 1, airingAtLesser: lesser },
      signal
    );
    const schedules = data.Page?.airingSchedules ?? [];
    for (const schedule of schedules) {
      if (!schedule.media || !Number.isFinite(schedule.airingAt) || !Number.isFinite(schedule.episode)) continue;
      entries.push({
        id: schedule.id,
        episode: schedule.episode,
        airingAt: schedule.airingAt,
        media: mapAniListMediaToAnimeEntry(schedule.media, entries.length),
      });
    }
    if (schedules.length < perPage) break;
  }

  return entries.sort((a, b) => a.airingAt - b.airingAt || a.id - b.id);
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

interface RawAniListStaffMediaEdge {
  characterRole?: string | null;
  staffRole?: string | null;
  characters?: Array<{ name?: { full?: string | null } | null }> | null;
  node?: {
    id: number;
    type?: string | null;
    format?: string | null;
    genres?: string[] | null;
    seasonYear?: number | null;
    averageScore?: number | null;
    isAdult?: boolean | null;
    title?: {
      english?: string | null;
      romaji?: string | null;
      native?: string | null;
    } | null;
    coverImage?: {
      extraLarge?: string | null;
      large?: string | null;
    } | null;
    bannerImage?: string | null;
  } | null;
}

interface RawAniListStaffResponse {
  Staff: {
    id: number;
    name?: { full?: string | null; native?: string | null } | null;
    image?: { large?: string | null } | null;
    primaryOccupations?: string[] | null;
    description?: string | null;
    characterMedia?: {
      edges?: RawAniListStaffMediaEdge[] | null;
    } | null;
    staffMedia?: {
      edges?: RawAniListStaffMediaEdge[] | null;
    } | null;
  } | null;
}

const STAFF_PROFILE_FIELDS = `
  id
  name { full native }
  image { large }
  primaryOccupations
  description(asHtml: false)
  characterMedia(sort: POPULARITY_DESC, page: 1, perPage: 36) {
    edges {
      characterRole
      characters { name { full } }
      node {
        id
        type
        format
        genres
        seasonYear
        averageScore
        isAdult
        title { english romaji native }
        coverImage { extraLarge large }
        bannerImage
      }
    }
  }
  staffMedia(sort: POPULARITY_DESC, page: 1, perPage: 30) {
    edges {
      staffRole
      node {
        id
        type
        format
        genres
        seasonYear
        averageScore
        isAdult
        title { english romaji native }
        coverImage { extraLarge large }
        bannerImage
      }
    }
  }
`;

const STAFF_BY_ID_QUERY = `
  query ($id: Int) {
    Staff(id: $id) {
      ${STAFF_PROFILE_FIELDS}
    }
  }
`;

const STAFF_BY_NAME_QUERY = `
  query ($search: String) {
    Staff(search: $search) {
      ${STAFF_PROFILE_FIELDS}
    }
  }
`;

const staffProfileCache = new Map<string, StaffProfileData>();

function mapStaffEdgesToWorks(
  edges: RawAniListStaffMediaEdge[] | null | undefined,
  kind: 'character' | 'staff'
): ActorFilmographyItem[] {
  if (!Array.isArray(edges)) return [];
  const items: ActorFilmographyItem[] = [];

  for (const edge of edges) {
    const node = edge?.node;
    if (!node || !node.id || node.isAdult) continue;
    if (node.type && node.type !== 'ANIME') continue;
    const title =
      node.title?.english || node.title?.romaji || node.title?.native || `Anime #${node.id}`;
    const genres = (node.genres ?? []).filter(Boolean);
    const characterName =
      kind === 'character' ? edge.characters?.[0]?.name?.full ?? undefined : undefined;
    const staffRole =
      kind === 'staff' ? normalizeStaffRoleLabel(edge.staffRole) : undefined;

    const draft: ActorFilmographyItem = {
      id: String(node.id),
      title,
      englishTitle: node.title?.english || undefined,
      romajiTitle: node.title?.romaji || undefined,
      nativeTitle: node.title?.native || undefined,
      subtitle: '',
      format: node.format || 'TV',
      genres: genres.length > 0 ? genres : ['Anime'],
      posterUrl: node.coverImage?.extraLarge || node.coverImage?.large || undefined,
      bannerImage: node.bannerImage || undefined,
      releaseYear: node.seasonYear ? String(node.seasonYear) : undefined,
      averageScore: node.averageScore ?? undefined,
      isAdult: Boolean(node.isAdult),
      characterName,
      staffRole,
    };
    draft.subtitle = deriveWorkSubtitle(draft);
    items.push(draft);
  }

  return items;
}

export async function fetchStaffProfile(
  params: { staffId?: number; name?: string },
  signal?: AbortSignal
): Promise<StaffProfileData | null> {
  const hasId =
    typeof params.staffId === 'number' &&
    Number.isInteger(params.staffId) &&
    params.staffId > 0;
  const cleanName = params.name?.trim() || '';
  if (!hasId && !cleanName) return null;

  const cacheKey = hasId ? `id:${params.staffId}` : `name:${cleanName.toLowerCase()}`;
  const cached = staffProfileCache.get(cacheKey);
  if (cached) return cached;

  let staff: RawAniListStaffResponse['Staff'] | null = null;
  if (hasId) {
    try {
      const data = await runAniListQuery<RawAniListStaffResponse>(
        STAFF_BY_ID_QUERY,
        { id: params.staffId },
        signal
      );
      staff = data.Staff;
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
  }

  if (!staff && cleanName) {
    const data = await runAniListQuery<RawAniListStaffResponse>(
      STAFF_BY_NAME_QUERY,
      { search: cleanName },
      signal
    );
    staff = data.Staff;
  }

  if (!staff) return null;

  const charWorks = mapStaffEdgesToWorks(staff.characterMedia?.edges, 'character');
  const staffWorks = mapStaffEdgesToWorks(staff.staffMedia?.edges, 'staff');
  const rawImg = staff.image?.large;

  const profile: StaffProfileData = {
    staffId: staff.id,
    name: staff.name?.full?.trim() || cleanName || 'Unknown Artist',
    nativeName: staff.name?.native?.trim() || undefined,
    imageUrl: isAniListPlaceholderImage(rawImg) ? undefined : rawImg || undefined,
    occupations: (staff.primaryOccupations ?? []).filter(Boolean),
    description: staff.description ? stripHtmlTags(staff.description) : undefined,
    works: [...charWorks, ...staffWorks],
  };

  staffProfileCache.set(`id:${staff.id}`, profile);
  if (cleanName) {
    staffProfileCache.set(`name:${cleanName.toLowerCase()}`, profile);
  }
  return profile;
}

const POSTERS_BY_IDS_QUERY = `
  query ($ids: [Int]) {
    Page(perPage: 20) {
      media(id_in: $ids, type: ANIME) {
        id
        coverImage {
          extraLarge
          large
        }
      }
    }
  }
`;

export async function fetchAnimePostersByIds(
  ids: number[],
  signal?: AbortSignal
): Promise<Record<string, string>> {
  const validIds = Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n > 0)));
  if (validIds.length === 0) return {};
  try {
    const data = await runAniListQuery<{
      Page: {
        media: Array<{
          id: number;
          coverImage?: { extraLarge?: string | null; large?: string | null } | null;
        }>;
      };
    }>(POSTERS_BY_IDS_QUERY, { ids: validIds }, signal);
    const out: Record<string, string> = {};
    for (const item of data?.Page?.media ?? []) {
      const poster = item.coverImage?.extraLarge || item.coverImage?.large;
      if (item.id && poster) {
        out[String(item.id)] = poster;
      }
    }
    return out;
  } catch {
    return {};
  }
}

const GENRE_MEDIA_FIELDS = `
  id
  idMal
  format
  averageScore
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  description
  genres
  episodes
  duration
  seasonYear
  studios(isMain: true) { nodes { name } }
`;

const GENRE_SHOWCASE_QUERY = `
  query ($genreName: String, $perPage: Int) {
    popular: Page(page: 1, perPage: $perPage) {
      media(type: ANIME, isAdult: false, genre_in: [$genreName], sort: POPULARITY_DESC) {
        ${GENRE_MEDIA_FIELDS}
      }
    }
    trending: Page(page: 1, perPage: $perPage) {
      media(type: ANIME, isAdult: false, genre_in: [$genreName], sort: TRENDING_DESC) {
        ${GENRE_MEDIA_FIELDS}
      }
    }
    recent: Page(page: 1, perPage: $perPage) {
      media(type: ANIME, isAdult: false, genre_in: [$genreName], sort: ID_DESC) {
        ${GENRE_MEDIA_FIELDS}
      }
    }
  }
`;

const ALL_GENRE_SHOWCASE_QUERY = `
  query ($perPage: Int) {
    popular: Page(page: 1, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
        ${GENRE_MEDIA_FIELDS}
      }
    }
    trending: Page(page: 1, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
        ${GENRE_MEDIA_FIELDS}
      }
    }
    recent: Page(page: 1, perPage: $perPage) {
      media(type: ANIME, isAdult: false, sort: ID_DESC) {
        ${GENRE_MEDIA_FIELDS}
      }
    }
  }
`;

export interface GenreShowcaseResult {
  popular: AnimeEntry[];
  trending: AnimeEntry[];
  recent: AnimeEntry[];
}

export async function fetchGenreCategoryShowcase(
  genreName: string,
  perPage: number = 20,
  signal?: AbortSignal
): Promise<GenreShowcaseResult> {
  const cleanGenre = genreName.trim();
  const useAll = !cleanGenre || cleanGenre.toLowerCase() === 'all';
  const query = useAll ? ALL_GENRE_SHOWCASE_QUERY : GENRE_SHOWCASE_QUERY;
  const variables = useAll ? { perPage } : { genreName: cleanGenre, perPage };

  const data = await runAniListQuery<{
    popular?: { media?: AniListMedia[] };
    trending?: { media?: AniListMedia[] };
    recent?: { media?: AniListMedia[] };
  }>(query, variables, signal);

  return {
    popular: (data.popular?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i)),
    trending: (data.trending?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i)),
    recent: (data.recent?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i)),
  };
}

const UNRELEASED_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, status: NOT_YET_RELEASED, isAdult: false, sort: POPULARITY_DESC) {
        id
        idMal
        format
        averageScore
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        description
        genres
        episodes
        duration
        seasonYear
        status
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

export async function fetchUnreleasedAnime(
  perPage: number = 20,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  try {
    const data = await runAniListQuery<{
      Page?: { media?: AniListMedia[] };
    }>(UNRELEASED_QUERY, { page: 1, perPage }, signal);
    return (data.Page?.media ?? []).map((m, i) => mapAniListMediaToAnimeEntry(m, i));
  } catch {
    return [];
  }
}
