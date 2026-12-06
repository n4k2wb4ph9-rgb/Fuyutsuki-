import { resolveKitsuId } from './stream-providers/kitsuMap.ts';

export const DEFAULT_AIO_METADATA_BASE_URL =
  'https://aiometadata.elfhosted.com/stremio/46aff6dd-8691-44ff-a016-a1ce3c6274f5';

export interface AioMetaVideo {
  id: string;
  title: string;
  season: number;
  episode: number;
  thumbnail: string | null;
  overview: string;
  released: string | null;
  runtime: string | null;
}

export interface AioMetaData {
  id: string;
  name: string;
  description: string;
  poster: string | null;
  background: string | null;
  logo: string | null;
  year: string | null;
  genres: string[];
  runtime: string | null;
  status: string | null;
  videos: AioMetaVideo[];
}

export interface AioMetaResult {
  kitsuId: number;
  meta: AioMetaData;
}

interface RawAioMetaVideo {
  id?: unknown;
  title?: unknown;
  name?: unknown;
  season?: unknown;
  episode?: unknown;
  number?: unknown;
  thumbnail?: unknown;
  overview?: unknown;
  description?: unknown;
  released?: unknown;
  runtime?: unknown;
}

interface RawAioMetaPayload {
  meta?: {
    id?: unknown;
    name?: unknown;
    description?: unknown;
    poster?: unknown;
    _rawPosterUrl?: unknown;
    background?: unknown;
    landscapePoster?: unknown;
    logo?: unknown;
    year?: unknown;
    genres?: unknown;
    runtime?: unknown;
    status?: unknown;
    _providerArt?: {
      poster?: unknown;
      background?: unknown;
      landscape?: unknown;
      logo?: unknown;
    } | null;
    videos?: unknown;
  } | null;
}

export function getAioMetadataBaseUrl(): string {
  const configured = process.env.AIO_METADATA_BASE_URL?.trim();
  const base = configured || DEFAULT_AIO_METADATA_BASE_URL;
  return base.replace(/[\s*/]+$/, '');
}

export function buildAioMetaUrl(
  kitsuId: number | string,
  type: 'series' | 'movie' = 'series',
  baseUrl: string = getAioMetadataBaseUrl()
): string {
  const cleanId = String(kitsuId).trim().replace(/^kitsu:/i, '');
  const cleanBase = baseUrl.replace(/[\s*/]+$/, '');
  return `${cleanBase}/meta/${type}/kitsu:${encodeURIComponent(cleanId)}.json`;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asSafeInteger(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return fallback;
}

export function parseAioMetaResponse(payload: unknown): AioMetaData | null {
  if (!payload || typeof payload !== 'object') return null;
  const rawMeta = (payload as RawAioMetaPayload).meta;
  if (!rawMeta || typeof rawMeta !== 'object') return null;

  const name = asNonEmptyString(rawMeta.name);
  if (!name) return null;

  const id = asNonEmptyString(rawMeta.id) ?? '';
  const description = asNonEmptyString(rawMeta.description) ?? '';

  const providerArt = rawMeta._providerArt ?? null;
  const poster =
    asNonEmptyString(rawMeta.poster) ??
    asNonEmptyString(providerArt?.poster) ??
    asNonEmptyString(rawMeta._rawPosterUrl) ??
    null;

  const background =
    asNonEmptyString(rawMeta.background) ??
    asNonEmptyString(providerArt?.background) ??
    asNonEmptyString(providerArt?.landscape) ??
    asNonEmptyString(rawMeta.landscapePoster) ??
    null;

  const logo =
    asNonEmptyString(rawMeta.logo) ??
    asNonEmptyString(providerArt?.logo) ??
    null;

  const genres = Array.isArray(rawMeta.genres)
    ? rawMeta.genres
        .map((g) => asNonEmptyString(g))
        .filter((g): g is string => g !== null)
    : [];

  const rawVideos = Array.isArray(rawMeta.videos)
    ? (rawMeta.videos as RawAioMetaVideo[])
    : [];

  const videos: AioMetaVideo[] = rawVideos
    .map((video, index): AioMetaVideo | null => {
      if (!video || typeof video !== 'object') return null;
      const episodeNum = asSafeInteger(video.episode ?? video.number, index + 1);
      const seasonNum = asSafeInteger(video.season, 1);
      const title =
        asNonEmptyString(video.title) ??
        asNonEmptyString(video.name) ??
        `Episode ${episodeNum}`;

      return {
        id: asNonEmptyString(video.id) ?? `ep-${seasonNum}-${episodeNum}`,
        title,
        season: seasonNum,
        episode: episodeNum,
        thumbnail: asNonEmptyString(video.thumbnail),
        overview:
          asNonEmptyString(video.overview) ??
          asNonEmptyString(video.description) ??
          '',
        released: asNonEmptyString(video.released),
        runtime: asNonEmptyString(video.runtime),
      };
    })
    .filter((v): v is AioMetaVideo => v !== null);

  return {
    id,
    name,
    description,
    poster,
    background,
    logo,
    year: asNonEmptyString(rawMeta.year),
    genres,
    runtime: asNonEmptyString(rawMeta.runtime),
    status: asNonEmptyString(rawMeta.status),
    videos,
  };
}

export async function fetchAioMeta(
  idOrSlug: string | number,
  options: {
    kitsuId?: number;
    title?: string;
    type?: 'series' | 'movie';
    signal?: AbortSignal;
    fetchFn?: typeof fetch;
  } = {}
): Promise<AioMetaResult | null> {
  const fetchFn = options.fetchFn ?? fetch;
  const rawStr = String(idOrSlug).trim();

  let kitsuId = options.kitsuId;
  if (!kitsuId) {
    if (/^kitsu:\d{1,10}$/i.test(rawStr)) {
      kitsuId = Number(rawStr.replace(/^kitsu:/i, ''));
    } else {
      kitsuId = await resolveKitsuId({
        anilistId: rawStr,
        title: options.title,
        signal: options.signal,
      });
      if (!kitsuId && /^\d{1,10}$/.test(rawStr)) {
        kitsuId = Number(rawStr);
      }
    }
  }

  if (!kitsuId || !Number.isInteger(kitsuId) || kitsuId <= 0) {
    return null;
  }

  const candidateTypes: Array<'series' | 'movie'> =
    options.type === 'movie' ? ['movie', 'series'] : ['series', 'movie'];

  for (const mediaType of candidateTypes) {
    const url = buildAioMetaUrl(kitsuId, mediaType);
    try {
      const res = await fetchFn(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: options.signal,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const parsed = parseAioMetaResponse(json);
      if (parsed) {
        return { kitsuId, meta: parsed };
      }
    } catch {
      if (options.signal?.aborted) {
        return null;
      }
    }
  }

  return null;
}
