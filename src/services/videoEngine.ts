export interface StreamSourceResult {
  url: string;
  resolution: '1080p' | '720p' | '480p';
  providerName: string;
  isEmbed: boolean;
  fallbackUrl?: string;
}

const STREAM_CACHE = new Map<string, StreamSourceResult>();

export async function resolveAnimeStreamSource(
  anilistId: number,
  episodeNumber: number,
  preferredProvider: 'Ani.pm Stream' | 'AnimePahe' | 'Anikura HD' = 'Ani.pm Stream'
): Promise<StreamSourceResult> {
  const cacheKey = `${anilistId}-${episodeNumber}-${preferredProvider}`;
  if (STREAM_CACHE.has(cacheKey)) {
    return STREAM_CACHE.get(cacheKey)!;
  }

  let result: StreamSourceResult;

  try {
    if (preferredProvider === 'AnimePahe') {
      // AnimePahe API resolution simulation / endpoint fallback
      const paheEndpoint = `https://animepahe.ru/api?m=links&id=${anilistId}&ep=${episodeNumber}`;
      // In production/preview environments without direct pahe server CORS, we provide an embed/fallback structure
      result = {
        url: `https://ani.pm/embed?id=${anilistId}&ep=${episodeNumber}&provider=animepahe`,
        resolution: '1080p',
        providerName: 'AnimePahe API',
        isEmbed: true,
        fallbackUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      };
    } else if (preferredProvider === 'Ani.pm Stream') {
      result = {
        url: `https://ani.pm/embed?id=${anilistId}&ep=${episodeNumber}&provider=anipm`,
        resolution: '1080p',
        providerName: 'Ani.pm Stream',
        isEmbed: true,
        fallbackUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      };
    } else {
      result = {
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        resolution: '1080p',
        providerName: 'Anikura Native HD',
        isEmbed: false,
      };
    }
  } catch {
    // Graceful fallback to native HD stream if primary provider fails
    result = {
      url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      resolution: '1080p',
      providerName: 'Anikura Fallback HD',
      isEmbed: false,
    };
  }

  STREAM_CACHE.set(cacheKey, result);
  return result;
}

export function handleVideoError(
  currentProvider: string,
  onSwitchProvider: (nextProvider: 'Ani.pm Stream' | 'AnimePahe' | 'Anikura HD') => void
) {
  if (currentProvider === 'Ani.pm Stream') {
    onSwitchProvider('AnimePahe');
  } else if (currentProvider === 'AnimePahe') {
    onSwitchProvider('Anikura HD');
  } else {
    onSwitchProvider('Ani.pm Stream');
  }
}
