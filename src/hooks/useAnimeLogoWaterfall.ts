import { useEffect, useState } from 'react';
import {
  extractAniZipLogoAndSubtitle,
  extractFanartLogoUrl,
  parseAniListToTvdbCsv,
  type AniZipMappingPayload,
  type FanartResponsePayload,
  type TvdbMappingEntry,
} from '../utils/catalog';
import { fetchTvdbClearLogo } from '../api/tvdb';
import { fetchTmdbTitleArtwork } from '../api/tmdb';

const ANILIST_TO_TVDB_CSV_URL =
  'https://raw.githubusercontent.com/noggl/AniListToTVDB/main/mapping.csv';
const TVDB_MAPPING_STORAGE_KEY = 'anilist_tvdb_mapping_v1';

let tvdbMappingCache: Record<string, TvdbMappingEntry> | null = null;
let tvdbMappingInFlight: Promise<Record<string, TvdbMappingEntry>> | null = null;

export interface ArtworkWaterfallEntry {
  logoUrl: string;
  backdropUrl?: string;
  posterUrl?: string;
  logoAspectRatio?: number;
  japaneseTitle?: string;
  source: 'tmdb' | 'anizip' | 'fanart' | 'tvdb' | 'fallback';
}

const waterfallArtworkCache = new Map<string, ArtworkWaterfallEntry>();

export interface AnimeArtworkMeta {
  title?: string;
  nativeTitle?: string;
  releaseYear?: string;
  mediaFormat?: 'TV' | 'MOVIE';
  tmdbId?: number;
}

export async function loadAniListToTvdbMap(
  signal?: AbortSignal
): Promise<Record<string, TvdbMappingEntry>> {
  if (tvdbMappingCache) {
    return tvdbMappingCache;
  }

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
    // Ignore sessionStorage read errors
  }

  if (!tvdbMappingInFlight) {
    tvdbMappingInFlight = fetch(ANILIST_TO_TVDB_CSV_URL, { signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Mapping CSV returned HTTP ${res.status}`);
        }
        return res.text();
      })
      .then((csvText) => {
        const parsed = parseAniListToTvdbCsv(csvText);
        tvdbMappingCache = parsed;
        try {
          sessionStorage.setItem(TVDB_MAPPING_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore sessionStorage quota errors
        }
        return parsed;
      })
      .finally(() => {
        tvdbMappingInFlight = null;
      });
  }

  return tvdbMappingInFlight;
}

interface AniZipFullResponse extends AniZipMappingPayload {
  mappings?: {
    thetvdb_id?: number | string | null;
  } | null;
}

export function useAnimeLogoWaterfall(
  id: string | undefined,
  initialLogoUrl?: string,
  meta?: AnimeArtworkMeta
) {
  const [logoUrl, setLogoUrl] = useState<string>(initialLogoUrl ?? '');
  const [backdropUrl, setBackdropUrl] = useState<string | undefined>(undefined);
  const [posterUrl, setPosterUrl] = useState<string | undefined>(undefined);
  const [logoAspectRatio, setLogoAspectRatio] = useState<number | undefined>(undefined);
  const [artworkSource, setArtworkSource] =
    useState<ArtworkWaterfallEntry['source']>('fallback');
  const [japaneseTitle, setJapaneseTitle] = useState<string | undefined>(undefined);
  const [logoLoading, setLogoLoading] = useState<boolean>(false);
  const [logoFailed, setLogoFailed] = useState<boolean>(false);

  const metaTitle = meta?.title;
  const metaNativeTitle = meta?.nativeTitle;
  const metaYear = meta?.releaseYear;
  const metaFormat = meta?.mediaFormat;
  const metaTmdbId = meta?.tmdbId;

  useEffect(() => {
    setLogoUrl(initialLogoUrl ?? '');
    setBackdropUrl(undefined);
    setPosterUrl(undefined);
    setLogoAspectRatio(undefined);
    setArtworkSource('fallback');
    setJapaneseTitle(undefined);
    setLogoFailed(false);

    const numericId = Number(id);
    const hasNumericAniListId = Boolean(id && Number.isInteger(numericId) && numericId > 0);
    const cacheKey = hasNumericAniListId
      ? `anilist:${numericId}`
      : metaTitle
        ? `title:${metaTitle.toLowerCase()}`
        : id || '';

    if (!cacheKey) {
      setLogoLoading(false);
      if (!initialLogoUrl) {
        setLogoFailed(true);
      }
      return;
    }

    const cached = waterfallArtworkCache.get(cacheKey);
    if (cached) {
      setLogoUrl(cached.logoUrl || initialLogoUrl || '');
      setBackdropUrl(cached.backdropUrl);
      setPosterUrl(cached.posterUrl);
      setLogoAspectRatio(cached.logoAspectRatio);
      setArtworkSource(cached.source);
      setJapaneseTitle(cached.japaneseTitle);
      setLogoLoading(false);
      setLogoFailed(!cached.logoUrl && !initialLogoUrl);
      return;
    }

    const controller = new AbortController();
    let mounted = true;
    setLogoLoading(true);

    const resolveWaterfall = async () => {
      let resolvedLogo = '';
      let resolvedBackdrop: string | undefined;
      let resolvedPoster: string | undefined;
      let resolvedLogoAspect: number | undefined;
      let resolvedJaTitle: string | undefined;
      let resolvedSource: ArtworkWaterfallEntry['source'] = 'fallback';
      let aniZipTvdbId: string | undefined;

      // Step 1 (Primary & Authoritative): TMDB Artwork Pipeline (/api/tmdb/artwork)
      try {
        const tmdbResult = await fetchTmdbTitleArtwork(
          {
            tmdbId: metaTmdbId,
            anilistId: hasNumericAniListId ? numericId : undefined,
            title: metaTitle,
            nativeTitle: metaNativeTitle,
            year: metaYear,
            format: metaFormat,
          },
          controller.signal
        );

        if (tmdbResult.artwork) {
          if (tmdbResult.artwork.backdropUrl) {
            resolvedBackdrop = tmdbResult.artwork.backdropUrl;
          }
          if (tmdbResult.artwork.posterUrl) {
            resolvedPoster = tmdbResult.artwork.posterUrl;
          }
          if (tmdbResult.artwork.logoUrl) {
            resolvedLogo = tmdbResult.artwork.logoUrl;
            resolvedLogoAspect = tmdbResult.artwork.logoAspectRatio;
            resolvedSource = 'tmdb';
          }
        }
      } catch {
        // Proceed cleanly to secondary fallbacks
      }

      // Step 2: ani.zip fallback (if numeric AniList ID and no TMDB logo yet)
      if (!resolvedLogo && hasNumericAniListId) {
        try {
          const aniZipRes = await fetch(
            `https://api.ani.zip/mappings?anilist_id=${numericId}`,
            { signal: controller.signal }
          );
          if (aniZipRes.ok) {
            const aniZipData = (await aniZipRes.json()) as AniZipFullResponse;
            const extracted = extractAniZipLogoAndSubtitle(aniZipData);
            resolvedJaTitle = extracted.japaneseTitle;
            if (aniZipData?.mappings?.thetvdb_id) {
              aniZipTvdbId = String(aniZipData.mappings.thetvdb_id);
            }
            if (extracted.logoUrl) {
              resolvedLogo = extracted.logoUrl;
              resolvedSource = 'anizip';
            }
          }
        } catch {
          // Proceed to Step 3
        }
      }

      // Step 3: Fanart.tv & TVDB v4 fallback via AniListToTVDB CSV mapping
      if (!resolvedLogo && hasNumericAniListId) {
        let mappingEntry: TvdbMappingEntry | undefined;
        try {
          const csvMap = await loadAniListToTvdbMap(controller.signal);
          mappingEntry = csvMap[String(numericId)];
        } catch {
          // Fall through to aniZipTvdbId
        }

        const tvdbId = mappingEntry?.tvdbId || aniZipTvdbId;
        const movieId = mappingEntry?.movieId;
        const fanartApiKey = import.meta.env.VITE_FANART_API_KEY;

        if (fanartApiKey) {
          try {
            if (tvdbId) {
              const fanartRes = await fetch(
                `https://webservice.fanart.tv/v3/tv/${tvdbId}?api_key=${fanartApiKey}`,
                { signal: controller.signal }
              );
              if (fanartRes.ok) {
                const fanartData =
                  (await fanartRes.json()) as FanartResponsePayload;
                resolvedLogo = extractFanartLogoUrl(fanartData);
                if (resolvedLogo) resolvedSource = 'fanart';
              }
            } else if (movieId) {
              const fanartRes = await fetch(
                `https://webservice.fanart.tv/v3/movies/${movieId}?api_key=${fanartApiKey}`,
                { signal: controller.signal }
              );
              if (fanartRes.ok) {
                const fanartData =
                  (await fanartRes.json()) as FanartResponsePayload;
                resolvedLogo = extractFanartLogoUrl(fanartData);
                if (resolvedLogo) resolvedSource = 'fanart';
              }
            }
          } catch {
            // Proceed to TVDB v4 fallback
          }
        }

        if (!resolvedLogo && (tvdbId || movieId)) {
          resolvedLogo = await fetchTvdbClearLogo(
            tvdbId || movieId || '',
            tvdbId ? 'series' : 'movies',
            controller.signal
          );
          if (resolvedLogo) resolvedSource = 'tvdb';
        }
      }

      if (!mounted) return;

      const entry: ArtworkWaterfallEntry = {
        logoUrl: resolvedLogo,
        backdropUrl: resolvedBackdrop,
        posterUrl: resolvedPoster,
        logoAspectRatio: resolvedLogoAspect,
        japaneseTitle: resolvedJaTitle,
        source: resolvedSource,
      };
      waterfallArtworkCache.set(cacheKey, entry);

      if (resolvedBackdrop) setBackdropUrl(resolvedBackdrop);
      if (resolvedPoster) setPosterUrl(resolvedPoster);
      if (resolvedLogoAspect) setLogoAspectRatio(resolvedLogoAspect);
      setArtworkSource(resolvedSource);

      if (resolvedJaTitle) {
        setJapaneseTitle(resolvedJaTitle);
      }

      if (resolvedLogo) {
        setLogoUrl(resolvedLogo);
        setLogoFailed(false);
      } else if (initialLogoUrl) {
        setLogoUrl(initialLogoUrl);
        setLogoFailed(false);
      } else {
        setLogoUrl('');
        setLogoFailed(true);
      }
      setLogoLoading(false);
    };

    void resolveWaterfall();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [id, initialLogoUrl, metaTitle, metaNativeTitle, metaYear, metaFormat, metaTmdbId]);

  return {
    logoUrl,
    backdropUrl,
    posterUrl,
    logoAspectRatio,
    artworkSource,
    japaneseTitle,
    logoLoading,
    logoFailed,
    markLogoFailed: () => setLogoFailed(true),
  };
}
