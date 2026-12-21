import type { EpisodeItem, ArtTheme } from '../data/mockData';
import { parseAniListToTvdbCsv, type TvdbMappingEntry } from '../utils/catalog';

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

interface TvdbEpisodeRecord {
  number?: number | null;
  seasonNumber?: number | null;
  name?: string | null;
  overview?: string | null;
  runtime?: number | null;
  image?: string | null;
}


const ANILIST_TO_TVDB_CSV_URL =
  'https://raw.githubusercontent.com/noggl/AniListToTVDB/main/mapping.csv';
const TVDB_MAPPING_STORAGE_KEY = 'anilist_tvdb_mapping_v1';

let tvdbMappingCache: Record<string, TvdbMappingEntry> | null = null;
let tvdbMappingInFlight: Promise<Record<string, TvdbMappingEntry>> | null = null;

/** AniList to TVDB id map (episode enrichment only, not logos). */
export async function loadAniListToTvdbMap(
  signal?: AbortSignal
): Promise<Record<string, TvdbMappingEntry>> {
  if (tvdbMappingCache) return tvdbMappingCache;

  try {
    const cachedRaw = sessionStorage.getItem(TVDB_MAPPING_STORAGE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as Record<string, TvdbMappingEntry>;
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
        tvdbMappingCache = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  if (!tvdbMappingInFlight) {
    tvdbMappingInFlight = fetch(ANILIST_TO_TVDB_CSV_URL, { signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Mapping CSV returned HTTP ${res.status}`);
        return res.text();
      })
      .then((csvText) => {
        const parsed = parseAniListToTvdbCsv(csvText);
        tvdbMappingCache = parsed;
        try {
          sessionStorage.setItem(TVDB_MAPPING_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // ignore
        }
        return parsed;
      })
      .finally(() => {
        tvdbMappingInFlight = null;
      });
  }

  return tvdbMappingInFlight;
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
      description: ep.overview?.trim() || '',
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
