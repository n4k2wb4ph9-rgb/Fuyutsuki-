/**
 * Multi-source anime search: AniList + Jikan (MAL) + Kitsu.
 * Results are normalized to AnimeEntry and deduped by AniList/MAL id.
 */
import type { AnimeEntry, ArtTheme } from '../types/anime';
import { searchAnime as searchAniListOnly } from './anilist';
import { isUnreleasedStatus } from '../utils/seasonMedia';
import { fetchTenraiSearchData, mapTenraiUpcomingItems } from './tenrai';

/**
 * Only query Tenrai during search when no AniList results exist or when the top
 * AniList match is unreleased (NOT_YET_RELEASED / Not yet aired).
 * Released/airing searches like "One Piece" or "Frieren" stay on the existing pipeline.
 */
export function shouldQueryTenraiForSearch(
  query: string,
  anilistResults: readonly AnimeEntry[],
): boolean {
  return query.trim().length >= 2 && (
    anilistResults.length === 0 ||
    Boolean(anilistResults[0]?.isUpcoming || isUnreleasedStatus(anilistResults[0]?.status))
  );
}

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const KITSU_BASE = 'https://kitsu.io/api/edge';
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const THEMES: ArtTheme[] = [
  { from: '#050A1F', via: '#0E1F47', to: '#000000', accent: '#0A84FF', motif: 'portal' },
  { from: '#1A0A0A', via: '#4A1515', to: '#000000', accent: '#FF453A', motif: 'blades' },
  { from: '#0A1A12', via: '#0E3A28', to: '#000000', accent: '#30D158', motif: 'aurora' },
  { from: '#120A1A', via: '#2A154A', to: '#000000', accent: '#BF5AF2', motif: 'prism' },
];

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function searchLocalAnime(
  entries: AnimeEntry[],
  query: string,
  limit = 50
): AnimeEntry[] {
  const cleanQuery = query.trim();
  if (!cleanQuery || limit <= 0) return [];

  const normalizedQuery = normalizeSearchText(cleanQuery);
  if (!normalizedQuery) return [];
  const matches = new Map<string, { entry: AnimeEntry; rank: number }>();
  for (const entry of entries) {
    if (!entry?.id || !entry.title) continue;
    const titles = [
      entry.title,
      entry.englishTitle || '',
      entry.romajiTitle || '',
      entry.nativeTitle || '',
    ];
    const normalizedTitles = titles.map(normalizeSearchText).filter(Boolean);
    const titleMatch = normalizedTitles.some((title) => title.includes(normalizedQuery));
    const titlePrefix = normalizedTitles.some((title) => title.startsWith(normalizedQuery));
    const metadata = normalizeSearchText(
      [entry.genre, ...(entry.genres || []), entry.studio].filter(Boolean).join(' ')
    );
    if (!titleMatch && !metadata.includes(normalizedQuery)) continue;

    const rank = titlePrefix ? 0 : titleMatch ? 1 : 2;
    const existing = matches.get(entry.id);
    if (!existing || rank < existing.rank) matches.set(entry.id, { entry, rank });
  }

  return Array.from(matches.values())
    .sort((a, b) => a.rank - b.rank || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit)
    .map(({ entry }) => entry);
}

export function mergeAnimeSearchResults(
  ...collections: AnimeEntry[][]
): AnimeEntry[] {
  const ids = new Set<string>();
  const titles = new Set<string>();
  const byMalId = new Map<number, number>();
  const merged: AnimeEntry[] = [];

  for (const collection of collections) {
    for (const entry of collection) {
      if (!entry?.id || !entry.title) continue;
      const existingIndex = entry.malId ? byMalId.get(entry.malId) : undefined;
      if (existingIndex != null) {
        const existing = merged[existingIndex];
        const existingIsUpcoming = Boolean(existing.isUpcoming || isUnreleasedStatus(existing.status));
        const incomingIsUpcoming = Boolean(entry.isUpcoming || isUnreleasedStatus(entry.status));
        if (!existingIsUpcoming && incomingIsUpcoming) continue;
        const preferIncomingReleased = existingIsUpcoming && !incomingIsUpcoming;
        const upcoming = !preferIncomingReleased && (existingIsUpcoming || incomingIsUpcoming)
          ? (incomingIsUpcoming ? entry : existing)
          : undefined;
        const preferredId = preferIncomingReleased
          ? entry.id
          : /^\d+$/.test(entry.id) ? entry.id : existing.id;
        merged[existingIndex] = {
          ...existing,
          ...entry,
          id: preferredId,
          malId: entry.malId || existing.malId,
          anilistId: entry.anilistId || existing.anilistId || (/^\d+$/.test(preferredId) ? Number(preferredId) : undefined),
          posterUrl: preferIncomingReleased ? entry.posterUrl || existing.posterUrl : existing.posterUrl || entry.posterUrl,
          anilistPoster: preferIncomingReleased ? entry.anilistPoster || existing.anilistPoster : existing.anilistPoster || entry.anilistPoster,
          bannerImage: preferIncomingReleased ? entry.bannerImage || existing.bannerImage : existing.bannerImage || entry.bannerImage,
          heroUrl: preferIncomingReleased ? entry.heroUrl || existing.heroUrl : existing.heroUrl || entry.heroUrl,
          isUpcoming: preferIncomingReleased ? false : (existingIsUpcoming || incomingIsUpcoming || undefined),
          upcoming: preferIncomingReleased ? undefined : (entry.upcoming || existing.upcoming),
          ...(upcoming ? {
            status: 'Not yet aired',
            title: upcoming.title || entry.title,
            englishTitle: upcoming.englishTitle || entry.englishTitle,
            romajiTitle: upcoming.romajiTitle || entry.romajiTitle,
            nativeTitle: upcoming.nativeTitle || entry.nativeTitle,
            synopsis: upcoming.synopsis || entry.synopsis,
            genres: upcoming.genres?.length ? upcoming.genres : entry.genres,
            genre: upcoming.genre || entry.genre,
            totalEpisodes: upcoming.totalEpisodes ?? entry.totalEpisodes,
            averageScore: upcoming.averageScore ?? entry.averageScore,
            rawFormat: upcoming.rawFormat || entry.rawFormat,
            releaseYear: upcoming.releaseYear || entry.releaseYear,
            source: upcoming.source || entry.source,
            rating: upcoming.rating || entry.rating,
            studio: upcoming.studio || entry.studio,
          } : {}),
        };
        ids.add(preferredId);
        continue;
      }
      if (ids.has(entry.id)) continue;
      const title = normalizeSearchText(entry.title);
      if (title && titles.has(title)) continue;
      ids.add(entry.id);
      if (entry.malId) byMalId.set(entry.malId, merged.length);
      if (title) titles.add(title);
      merged.push(entry);
    }
  }
  return merged;
}

function themeAt(i: number): ArtTheme {
  return THEMES[i % THEMES.length];
}

function stripHtml(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Resolve AniList media id from a MAL id (best for detail-page links). */
async function anilistIdFromMal(
  malId: number,
  signal?: AbortSignal
): Promise<number | null> {
  const query = `query ($mal: Int) { Media(idMal: $mal, type: ANIME) { id } }`;
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables: { mal: malId } }),
      signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { Media?: { id?: number } | null };
    };
    const id = json.data?.Media?.id;
    return typeof id === 'number' && id > 0 ? id : null;
  } catch {
    return null;
  }
}

function baseEntry(partial: {
  id: string;
  malId?: number;
  kitsuId?: number;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
  synopsis?: string;
  posterUrl?: string;
  bannerImage?: string;
  genres?: string[];
  releaseYear?: string;
  totalEpisodes?: number;
  episodeDurationMinutes?: number;
  averageScore?: number;
  mediaFormat?: 'TV' | 'MOVIE';
  rawFormat?: string;
  studio?: string;
  index?: number;
}): AnimeEntry {
  const genres = partial.genres?.length ? partial.genres : ['Anime'];
  const artTheme = themeAt(partial.index ?? 0);
  return {
    id: partial.id,
    malId: partial.malId,
    kitsuId: partial.kitsuId,
    title: partial.title,
    englishTitle: partial.englishTitle,
    romajiTitle: partial.romajiTitle,
    nativeTitle: partial.nativeTitle,
    genre: genres[0],
    genres,
    categoryLabel: genres[0] || 'Anime',
    releaseYear: partial.releaseYear || '',
    rating: 'NR',
    studio: partial.studio || '',
    regionOfOrigin: 'Japan',
    badges: [],
    synopsis: partial.synopsis || '',
    posterUrl: partial.posterUrl,
    bannerImage: partial.bannerImage,
    heroUrl: partial.bannerImage || partial.posterUrl,
    mediaFormat: partial.mediaFormat,
    rawFormat: partial.rawFormat,
    totalEpisodes: partial.totalEpisodes,
    episodeDurationMinutes: partial.episodeDurationMinutes,
    averageScore: partial.averageScore,
    relatedItems: [],
    relatedIds: [],
    seasons: [],
    cast: [],
    artTheme,
  };
}

interface JikanAnime {
  mal_id?: number;
  title?: string;
  title_english?: string | null;
  title_japanese?: string | null;
  titles?: Array<{ type?: string; title?: string }>;
  type?: string | null;
  episodes?: number | null;
  duration?: string | null;
  score?: number | null;
  year?: number | null;
  synopsis?: string | null;
  images?: {
    jpg?: { image_url?: string; large_image_url?: string };
    webp?: { large_image_url?: string };
  };
  genres?: Array<{ name?: string }>;
  studios?: Array<{ name?: string }>;
}

async function searchJikan(
  q: string,
  limit: number,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const url =
    `${JIKAN_BASE}/anime?q=${encodeURIComponent(q)}` +
    `&limit=${Math.min(limit, 25)}&sfw=false&order_by=popularity&sort=asc`;
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: JikanAnime[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    const out: AnimeEntry[] = [];

    // Resolve AniList ids for navigable detail links (parallel, capped).
    const malIds = rows
      .map((r) => r.mal_id)
      .filter((id): id is number => typeof id === 'number' && id > 0)
      .slice(0, 15);
    const alPairs = await Promise.all(
      malIds.map(async (mal) => [mal, await anilistIdFromMal(mal, signal)] as const)
    );
    const malToAl = new Map<number, number>();
    for (const [mal, al] of alPairs) {
      if (al) malToAl.set(mal, al);
    }

    rows.forEach((row, index) => {
      const malId = row.mal_id;
      if (!malId) return;
      const title =
        row.title_english?.trim() ||
        row.title?.trim() ||
        row.titles?.find((t) => t.type === 'English')?.title ||
        row.title ||
        `MAL #${malId}`;
      const alId = malToAl.get(malId);
      const format = (row.type || '').toUpperCase();
      const durationMatch = row.duration?.match(/(\d+)\s*min/i);
      out.push(
        baseEntry({
          id: alId ? String(alId) : `mal-${malId}`,
          malId,
          title,
          englishTitle:
            row.title_english?.trim() ||
            row.titles?.find((item) => item.type === 'English')?.title ||
            undefined,
          romajiTitle: row.title || undefined,
          nativeTitle: row.title_japanese || undefined,
          synopsis: stripHtml(row.synopsis),
          posterUrl:
            row.images?.webp?.large_image_url ||
            row.images?.jpg?.large_image_url ||
            row.images?.jpg?.image_url,
          genres: (row.genres || []).map((g) => g.name || '').filter(Boolean),
          releaseYear: row.year ? String(row.year) : '',
          totalEpisodes: row.episodes ?? undefined,
          episodeDurationMinutes: durationMatch
            ? Number(durationMatch[1])
            : undefined,
          averageScore:
            typeof row.score === 'number' ? Math.round(row.score * 10) : undefined,
          mediaFormat: format === 'MOVIE' ? 'MOVIE' : 'TV',
          rawFormat: format || undefined,
          studio: row.studios?.[0]?.name,
          index,
        })
      );
    });
    return out;
  } catch {
    return [];
  }
}

interface KitsuAnimeResource {
  id?: string;
  attributes?: {
    canonicalTitle?: string;
    titles?: Record<string, string | null | undefined>;
    synopsis?: string | null;
    description?: string | null;
    posterImage?: { large?: string; medium?: string; original?: string } | null;
    coverImage?: { large?: string; original?: string } | null;
    episodeCount?: number | null;
    episodeLength?: number | null;
    startDate?: string | null;
    showType?: string | null;
    averageRating?: string | null;
    subtype?: string | null;
  };
}

async function searchKitsu(
  q: string,
  limit: number,
  signal?: AbortSignal
): Promise<AnimeEntry[]> {
  const url =
    `${KITSU_BASE}/anime?filter[text]=${encodeURIComponent(q)}` +
    `&page[limit]=${Math.min(limit, 20)}`;
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
      },
      signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: KitsuAnimeResource[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    return rows.map((row, index) => {
      const a = row.attributes || {};
      const kitsuId = Number(row.id);
      const titles = a.titles || {};
      const title =
        a.canonicalTitle ||
        titles.en ||
        titles.en_jp ||
        titles.en_us ||
        titles.ja_jp ||
        `Kitsu #${row.id}`;
      const year = a.startDate ? a.startDate.slice(0, 4) : '';
      const subtype = (a.subtype || a.showType || '').toUpperCase();
      const rating = a.averageRating ? Number(a.averageRating) : NaN;
      return baseEntry({
        id: Number.isFinite(kitsuId) && kitsuId > 0 ? `kitsu-${kitsuId}` : `kitsu-${row.id}`,
        kitsuId: Number.isFinite(kitsuId) ? kitsuId : undefined,
        title,
        englishTitle: titles.en || titles.en_us || undefined,
        romajiTitle: titles.en_jp || undefined,
        nativeTitle: titles.ja_jp || undefined,
        synopsis: stripHtml(a.synopsis || a.description),
        posterUrl:
          a.posterImage?.large || a.posterImage?.original || a.posterImage?.medium,
        bannerImage: a.coverImage?.large || a.coverImage?.original || undefined,
        releaseYear: year,
        totalEpisodes: a.episodeCount ?? undefined,
        episodeDurationMinutes: a.episodeLength ?? undefined,
        averageScore: Number.isFinite(rating) ? Math.round(rating) : undefined,
        mediaFormat: subtype === 'MOVIE' ? 'MOVIE' : 'TV',
        rawFormat: subtype || undefined,
        index,
      });
    });
  } catch {
    return [];
  }
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, '');
}

/**
 * Search AniList + Jikan (MAL) + Kitsu in parallel and merge.
 * Prefer AniList-backed ids so /anime/:id detail pages keep working.
 */
export async function searchAnimeEverywhere(
  query: string,
  perPage: number = 50,
  signal?: AbortSignal,
  onPrimaryResults?: (entries: AnimeEntry[]) => void
): Promise<AnimeEntry[]> {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 2) return [];

  const anilistPromise = searchAniListOnly(clean, perPage, signal).catch(
    () => [] as AnimeEntry[]
  );
  const jikanPromise = searchJikan(clean, 25, signal);
  const kitsuPromise = searchKitsu(clean, 20, signal);

  const anilist = await anilistPromise;
  if (!signal?.aborted) onPrimaryResults?.(anilist);
  const tenraiPromise = shouldQueryTenraiForSearch(clean, anilist)
    ? fetchTenraiSearchData(clean, signal).catch(() => [])
    : Promise.resolve([]);
  const [jikan, kitsu, tenraiItems] = await Promise.all([
    jikanPromise,
    kitsuPromise,
    tenraiPromise,
  ]);
  const tenrai = await mapTenraiUpcomingItems(tenraiItems, anilist, signal);

  const byId = new Map<string, AnimeEntry>();
  const byMal = new Map<number, string>();
  const byTitle = new Map<string, string>();

  const enrichUpcoming = (existing: AnimeEntry, upcoming: AnimeEntry) => {
    if (!existing.isUpcoming && existing.status && !isUnreleasedStatus(existing.status)) {
      return;
    }
    existing.isUpcoming = true;
    existing.upcoming = upcoming.upcoming;
    existing.status = 'Not yet aired';
    existing.malId = existing.malId || upcoming.malId;
    existing.title = upcoming.title || existing.title;
    existing.englishTitle = upcoming.englishTitle || existing.englishTitle;
    existing.romajiTitle = upcoming.romajiTitle || existing.romajiTitle;
    existing.nativeTitle = upcoming.nativeTitle || existing.nativeTitle;
    existing.synopsis = upcoming.synopsis;
    existing.genres = upcoming.genres;
    existing.genre = upcoming.genre;
    existing.totalEpisodes = upcoming.totalEpisodes;
    existing.averageScore = upcoming.averageScore;
    existing.rawFormat = upcoming.rawFormat;
    existing.mediaFormat = upcoming.mediaFormat;
    existing.releaseYear = upcoming.releaseYear;
    existing.source = upcoming.source;
    existing.rating = upcoming.rating;
    existing.studio = upcoming.studio;
    existing.posterUrl = existing.posterUrl || upcoming.posterUrl;
  };

  const adopt = (item: AnimeEntry, prefer = false) => {
    if (!item?.id || !item.title) return;
    const titleKey = normalizeTitleKey(item.title);

    // Prefer existing AniList numeric id when titles collide
    if (byTitle.has(titleKey)) {
      const existingId = byTitle.get(titleKey)!;
      const existing = byId.get(existingId);
      if (existing) {
        if (item.isUpcoming) enrichUpcoming(existing, item);
        // Merge MAL/Kitsu ids onto AniList entry
        if (item.malId && !existing.malId) existing.malId = item.malId;
        if (item.kitsuId && !existing.kitsuId) existing.kitsuId = item.kitsuId;
        if (!prefer) return;
      }
    }

    if (item.malId && byMal.has(item.malId) && !prefer) {
      const existingId = byMal.get(item.malId)!;
      const existing = byId.get(existingId);
      if (existing) {
        if (item.isUpcoming) enrichUpcoming(existing, item);
        if (item.kitsuId && !existing.kitsuId) existing.kitsuId = item.kitsuId;
        return;
      }
    }

    if (byId.has(item.id) && !prefer) return;

    byId.set(item.id, item);
    if (item.malId) byMal.set(item.malId, item.id);
    if (titleKey) byTitle.set(titleKey, item.id);
  };

  // Keep AniList ids/artwork where available; Tenrai contributes upcoming status and fields.
  for (const item of anilist) adopt(item, true);
  for (const item of tenrai) adopt(item);
  for (const item of jikan) adopt(item);
  for (const item of kitsu) adopt(item);

  return Array.from(byId.values()).slice(0, Math.max(perPage, 40));
}
