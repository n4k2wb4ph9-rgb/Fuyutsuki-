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

export interface AioMetaApiResponse {
  ok: boolean;
  kitsuId?: number;
  name?: string;
  description?: string;
  poster?: string | null;
  background?: string | null;
  logo?: string | null;
  videos?: AioMetaVideo[];
  meta?: AioMetaData;
  error?: string;
}

const aioMetaCache = new Map<string, AioMetaData | null>();

export async function fetchAioMeta(
  id: string,
  options: {
    title?: string;
    type?: 'series' | 'movie';
    kitsuId?: number;
    bypassCache?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<AioMetaData | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;

  const cacheKey = `${cleanId}|${options.kitsuId ?? ''}|${options.title ?? ''}|${options.type ?? ''}`;
  if (!options.bypassCache && aioMetaCache.has(cacheKey)) {
    return aioMetaCache.get(cacheKey) ?? null;
  }

  const params = new URLSearchParams();
  if (options.title?.trim()) params.set('title', options.title.trim());
  if (options.type) params.set('type', options.type);
  if (options.kitsuId) params.set('kitsuId', String(options.kitsuId));

  const qs = params.toString();
  const url = `/api/meta/${encodeURIComponent(cleanId)}${qs ? `?${qs}` : ''}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: options.signal,
    });
    if (!res.ok) {
      if (res.status === 404) {
        aioMetaCache.set(cacheKey, null);
      }
      return null;
    }

    const data = (await res.json()) as AioMetaApiResponse;
    if (!data?.ok) {
      aioMetaCache.set(cacheKey, null);
      return null;
    }

    const meta: AioMetaData | null = data.meta
      ? data.meta
      : data.name
        ? {
            id: cleanId,
            name: data.name,
            description: data.description ?? '',
            poster: data.poster ?? null,
            background: data.background ?? null,
            logo: data.logo ?? null,
            year: null,
            genres: [],
            runtime: null,
            status: null,
            videos: Array.isArray(data.videos) ? data.videos : [],
          }
        : null;

    aioMetaCache.set(cacheKey, meta);
    return meta;
  } catch {
    return null;
  }
}
