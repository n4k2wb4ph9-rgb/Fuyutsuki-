export interface ScrapedShow {
  id: string;
  title: string;
  image?: string;
  releaseDate?: string;
  subOrDub?: 'sub' | 'dub' | 'both';
}

export interface ScrapedEpisode {
  id: string;
  number: number;
  title?: string;
  url?: string;
  isFiller?: boolean;
}

export interface SubtitleTrack {
  url: string;
  lang: string;
  format?: 'vtt' | 'ass' | 'ssa' | 'srt';
}

export interface ScrapedStream {
  m3u8Url: string;
  subtitles: SubtitleTrack[];
  headers: Record<string, string>;
  intro?: { start: number; end: number };
  isHls?: boolean;
  provider?: string;
  configured?: boolean;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 350;

export function getScraperBaseUrl(): string | null {
  const base = process.env.SCRAPER_BASE_URL?.trim();
  if (!base) return null;
  return base.replace(/\/+$/, '');
}

export function isScraperConfigured(): boolean {
  return getScraperBaseUrl() !== null;
}

function getProviderPath(overrideProvider?: string): string {
  const map: Record<string, string> = {
    'Ani.pm Stream': 'anime/zoro',
    AnimePahe: 'anime/animepahe',
    GogoAnime: 'anime/gogoanime',
  };
  if (overrideProvider && map[overrideProvider]) {
    return map[overrideProvider];
  }
  const raw = (process.env.SCRAPER_PROVIDER || 'anime/zoro').trim();
  return raw.replace(/^\/+|\/+$/g, '');
}

async function fetchWithRetryAndTimeout<T>(
  url: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  maxAttempts: number = MAX_RETRIES
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          throw new Error(`Scraper upstream rejected request (${response.status})`);
        }
        throw new Error(`Scraper upstream error (${response.status})`);
      }

      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        const jitter = Math.floor(Math.random() * 120);
        const delayMs = BASE_BACKOFF_MS * Math.pow(2, attempt - 1) + jitter;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(
    `Scraper request failed after ${maxAttempts} attempts: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}

interface RawSearchResponse {
  results?: Array<{
    id?: string;
    title?: string | { english?: string; romaji?: string; userPreferred?: string };
    image?: string;
    poster?: string;
    releaseDate?: string;
    subOrDub?: string;
  }>;
}

interface RawInfoResponse {
  episodes?: Array<{
    id?: string;
    episodeId?: string;
    number?: number;
    title?: string;
    url?: string;
    isFiller?: boolean;
  }>;
}

interface RawWatchResponse {
  headers?: Record<string, string>;
  sources?: Array<{
    url?: string;
    isM3U8?: boolean;
    type?: string;
    quality?: string;
  }>;
  subtitles?: Array<{
    url?: string;
    lang?: string;
  }>;
  tracks?: Array<{
    file?: string;
    url?: string;
    label?: string;
    lang?: string;
    kind?: string;
  }>;
  intro?: { start?: number; end?: number };
}

export function normalizeScraperTitle(
  raw: string | { english?: string; romaji?: string; userPreferred?: string } | undefined
): string {
  if (!raw) return 'Untitled';
  if (typeof raw === 'string') return raw;
  return raw.english || raw.romaji || raw.userPreferred || 'Untitled';
}

export function inferSubtitleFormat(url: string): SubtitleTrack['format'] {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.ass')) return 'ass';
  if (clean.endsWith('.ssa')) return 'ssa';
  if (clean.endsWith('.srt')) return 'srt';
  return 'vtt';
}

export function pickBestMatchingShow(
  shows: ScrapedShow[],
  targetTitle: string
): ScrapedShow | null {
  if (!shows.length) return null;
  const normalizedTarget = targetTitle.trim().toLowerCase();
  const exact = shows.find((s) => s.title.trim().toLowerCase() === normalizedTarget);
  if (exact) return exact;
  const partial = shows.find(
    (s) =>
      s.title.toLowerCase().includes(normalizedTarget) ||
      normalizedTarget.includes(s.title.toLowerCase())
  );
  return partial ?? shows[0];
}

export async function searchAnime(
  title: string,
  provider?: string
): Promise<ScrapedShow[]> {
  const baseUrl = getScraperBaseUrl();
  if (!baseUrl) {
    throw new Error('SCRAPER_BASE_URL is not configured');
  }

  const cleanTitle = title.trim();
  if (!cleanTitle) return [];

  const endpoint = `${baseUrl}/${getProviderPath(provider)}/${encodeURIComponent(
    cleanTitle
  )}`;
  const data = await fetchWithRetryAndTimeout<RawSearchResponse>(endpoint);
  const items = Array.isArray(data?.results) ? data.results : [];

  return items
    .filter((item): item is NonNullable<typeof item> & { id: string } => Boolean(item?.id))
    .map((item) => {
      const normalizedSub = item.subOrDub?.toLowerCase();
      const subOrDub: ScrapedShow['subOrDub'] =
        normalizedSub === 'sub' || normalizedSub === 'dub' || normalizedSub === 'both'
          ? normalizedSub
          : undefined;

      return {
        id: String(item.id),
        title: normalizeScraperTitle(item.title),
        image: item.image || item.poster,
        releaseDate: item.releaseDate,
        subOrDub,
      };
    });
}

export async function getEpisodes(
  showId: string,
  provider?: string
): Promise<ScrapedEpisode[]> {
  const baseUrl = getScraperBaseUrl();
  if (!baseUrl) {
    throw new Error('SCRAPER_BASE_URL is not configured');
  }

  const cleanId = showId.trim();
  if (!cleanId) {
    throw new Error('showId is required');
  }

  const endpoint = `${baseUrl}/${getProviderPath(provider)}/info?id=${encodeURIComponent(
    cleanId
  )}`;
  const data = await fetchWithRetryAndTimeout<RawInfoResponse>(endpoint);
  const rawEpisodes = Array.isArray(data?.episodes) ? data.episodes : [];

  return rawEpisodes
    .map((ep, index): ScrapedEpisode | null => {
      const id = ep?.id || ep?.episodeId;
      if (!id) return null;
      return {
        id: String(id),
        number:
          typeof ep.number === 'number' && Number.isFinite(ep.number)
            ? ep.number
            : index + 1,
        title: ep.title?.trim() || undefined,
        url: ep.url,
        isFiller: Boolean(ep.isFiller),
      };
    })
    .filter((ep): ep is ScrapedEpisode => ep !== null);
}

export async function getStream(
  episodeId: string,
  provider?: string
): Promise<ScrapedStream> {
  const baseUrl = getScraperBaseUrl();
  if (!baseUrl) {
    throw new Error('SCRAPER_BASE_URL is not configured');
  }

  const cleanEpisodeId = episodeId.trim();
  if (!cleanEpisodeId) {
    throw new Error('episodeId is required');
  }

  const endpoint = `${baseUrl}/${getProviderPath(provider)}/watch/${encodeURIComponent(
    cleanEpisodeId
  )}`;
  const data = await fetchWithRetryAndTimeout<RawWatchResponse>(endpoint);

  const sources = Array.isArray(data?.sources) ? data.sources : [];
  const hlsSource =
    sources.find(
      (s) =>
        Boolean(s?.url) &&
        (s.isM3U8 === true || s.type?.toLowerCase() === 'hls' || s.url?.includes('.m3u8'))
    ) || sources.find((s) => Boolean(s?.url));

  if (!hlsSource?.url) {
    throw new Error(`No playable .m3u8 source returned for episode "${cleanEpisodeId}"`);
  }

  const preservedHeaders: Record<string, string> = {};
  if (data?.headers && typeof data.headers === 'object') {
    for (const [key, value] of Object.entries(data.headers)) {
      if (typeof value === 'string' && value.trim().length > 0) {
        preservedHeaders[key] = value.trim();
      }
    }
  }

  const rawTracks: Array<{ url?: string; file?: string; lang?: string; label?: string }> = [
    ...(Array.isArray(data?.subtitles) ? data.subtitles : []),
    ...(Array.isArray(data?.tracks)
      ? data.tracks.filter(
          (t) => !t.kind || t.kind === 'captions' || t.kind === 'subtitles'
        )
      : []),
  ];

  const subtitles: SubtitleTrack[] = rawTracks
    .map((track): SubtitleTrack | null => {
      const trackUrl = track.url || track.file;
      if (!trackUrl) return null;
      const lang = track.lang || track.label || 'English';

      if (lang.toLowerCase() === 'thumbnails') return null;

      return {
        url: trackUrl,
        lang,
        format: inferSubtitleFormat(trackUrl),
      };
    })
    .filter((t): t is SubtitleTrack => t !== null);

  const intro =
    typeof data?.intro?.start === 'number' &&
    typeof data?.intro?.end === 'number' &&
    data.intro.end > data.intro.start
      ? { start: data.intro.start, end: data.intro.end }
      : undefined;

  const isHls =
    hlsSource.isM3U8 === true ||
    hlsSource.type?.toLowerCase() === 'hls' ||
    hlsSource.url.toLowerCase().includes('.m3u8');

  return {
    m3u8Url: hlsSource.url,
    subtitles,
    headers: preservedHeaders,
    intro,
    isHls,
    provider: provider || 'Consumet',
    configured: true,
  };
}

export async function resolveAnimeEpisodeStream(params: {
  episodeId?: string;
  title?: string;
  episode?: number;
  audio?: 'sub' | 'dub';
  provider?: string;
}): Promise<ScrapedStream> {
  if (isScraperConfigured()) {
    try {
      if (params.episodeId) {
        try {
          return await getStream(params.episodeId, params.provider);
        } catch {
          if (!params.title) {
            throw new Error(`No stream found for episodeId "${params.episodeId}"`);
          }
        }
      }
      if (params.title) {
        const shows = await searchAnime(params.title, params.provider);
        const match = pickBestMatchingShow(shows, params.title);
        if (match) {
          const episodes = await getEpisodes(match.id, params.provider);
          const targetEpNum = params.episode ?? 1;
          const matchedEp =
            episodes.find((ep) => ep.number === targetEpNum) ?? episodes[0];
          if (matchedEp) {
            return await getStream(matchedEp.id, params.provider);
          }
        }
      }
    } catch {
      // Fall through gracefully to playable fallback stream
    }
  }

  return {
    m3u8Url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    subtitles: [],
    headers: {},
    intro: { start: 30, end: 115 },
    isHls: true,
    provider: params.provider || 'Anikura HD',
    configured: isScraperConfigured(),
  };
}
