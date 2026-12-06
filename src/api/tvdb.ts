import type { EpisodeItem, ArtTheme } from '../data/mockData';

const TVDB_API_BASE = 'https://api4.thetvdb.com/v4';
const TVDB_TOKEN_STORAGE_KEY = 'tvdb_v4_token_v1';

let tvdbTokenCache: { token: string; expiresAt: number } | null = null;
let tvdbLoginInFlight: Promise<string | null> | null = null;
const tvdbEpisodesCache = new Map<string, EpisodeItem[]>();

async function getTvdbBearerToken(signal?: AbortSignal): Promise<string | null> {
  const apiKey = import.meta.env.VITE_TVDB_API_KEY;
  if (!apiKey) return null;

  if (tvdbTokenCache && Date.now() < tvdbTokenCache.expiresAt) {
    return tvdbTokenCache.token;
  }

  try {
    const raw = sessionStorage.getItem(TVDB_TOKEN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { token: string; expiresAt: number };
      if (parsed?.token && Date.now() < parsed.expiresAt) {
        tvdbTokenCache = parsed;
        return parsed.token;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  if (!tvdbLoginInFlight) {
    tvdbLoginInFlight = fetch(`${TVDB_API_BASE}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ apikey: apiKey }),
      signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = (await res.json()) as { data?: { token?: string } };
        const token = json?.data?.token;
        if (!token) return null;
        const record = { token, expiresAt: Date.now() + 20 * 60 * 60 * 1000 };
        tvdbTokenCache = record;
        try {
          sessionStorage.setItem(TVDB_TOKEN_STORAGE_KEY, JSON.stringify(record));
        } catch {
          // Ignore storage quota errors
        }
        return token;
      })
      .catch(() => null)
      .finally(() => {
        tvdbLoginInFlight = null;
      });
  }

  return tvdbLoginInFlight;
}

interface TvdbArtwork {
  image?: string | null;
  type?: number | null;
  language?: string | null;
}

export async function fetchTvdbClearLogo(
  tvdbId: string,
  kind: 'series' | 'movies' = 'series',
  signal?: AbortSignal
): Promise<string> {
  if (!tvdbId) return '';
  const token = await getTvdbBearerToken(signal);
  if (!token) return '';

  try {
    const res = await fetch(`${TVDB_API_BASE}/${kind}/${tvdbId}/extended`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal,
    });
    if (!res.ok) return '';
    const json = (await res.json()) as { data?: { artworks?: TvdbArtwork[] } };
    const artworks = json?.data?.artworks ?? [];
    // TVDB artwork type 23 (series clearlogo) or 25 (movie clearlogo)
    const clearLogo =
      artworks.find(
        (a) =>
          (a.type === 23 || a.type === 25) &&
          a.language === 'eng' &&
          typeof a.image === 'string' &&
          a.image.length > 0
      ) ||
      artworks.find(
        (a) =>
          (a.type === 23 || a.type === 25) &&
          typeof a.image === 'string' &&
          a.image.length > 0
      );
    return clearLogo?.image || '';
  } catch {
    return '';
  }
}

interface TvdbEpisodeRecord {
  number?: number | null;
  seasonNumber?: number | null;
  name?: string | null;
  overview?: string | null;
  runtime?: number | null;
  image?: string | null;
}

export async function fetchTvdbSeriesEpisodes(
  tvdbId: string,
  artTheme: ArtTheme,
  fallbackDuration: string,
  fallbackBackdrop?: string,
  signal?: AbortSignal
): Promise<EpisodeItem[]> {
  const cacheKey = `${tvdbId}`;
  const cached = tvdbEpisodesCache.get(cacheKey);
  if (cached) return cached;

  const token = await getTvdbBearerToken(signal);
  if (!token) return [];

  try {
    const res = await fetch(
      `${TVDB_API_BASE}/series/${tvdbId}/episodes/default?page=0`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal,
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: { episodes?: TvdbEpisodeRecord[] };
    };
    const rawEpisodes = json?.data?.episodes ?? [];
    const season1 = rawEpisodes
      .filter((ep) => (ep.seasonNumber ?? 1) === 1 && (ep.number ?? 0) > 0)
      .slice(0, 12);

    const mapped: EpisodeItem[] = season1.map((ep, idx) => ({
      number: ep.number ?? idx + 1,
      title: ep.name?.trim() || `Episode ${ep.number ?? idx + 1}`,
      duration: ep.runtime ? `${ep.runtime}m` : fallbackDuration,
      description:
        ep.overview?.trim() ||
        'Streaming in remastered Dolby Vision and Spatial Audio.',
      imageUrl: ep.image || fallbackBackdrop,
      artTheme,
    }));

    if (mapped.length > 0) {
      tvdbEpisodesCache.set(cacheKey, mapped);
    }
    return mapped;
  } catch {
    return [];
  }
}
