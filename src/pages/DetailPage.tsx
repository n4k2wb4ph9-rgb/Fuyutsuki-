import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import {
  type AnimeEntry,
  type CastMember,
  type EpisodeItem,
  type SeasonData,
} from '../types/anime';
import { fetchAnimeById, fetchSequelChain } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import {
  normalizeMediaType,
  useResolvedArtwork,
  type ArtworkResolveRequest,
} from '../services/artworkResolver';
import {
  fetchAnikuraCatalog,
  isAnikuraArtworkUrl,
  resolveAnikuraBannerUrl,
  mergeAnikuraMetadataIntoAnimeEntry,
  type AnikuraMetadata,
} from '../services/anikuraCatalog';
import { fetchTvdbSeriesEpisodes, loadAniListToTvdbMap } from '../api/tvdb';
import {
  fetchTmdbDetailArtwork,
  type TmdbArtworkSuccess,
} from '../api/tmdbArtwork';
import { fetchMalAnimeTrailers } from '../api/animeTrailers';
import { fetchMalAnimeScore } from '../api/malRatings';
import { fetchTenraiAnimeByMalId } from '../api/tenrai';
import { mergeUniqueTrailers } from '../utils/trailers';
import { useAppState } from '../context/AppStateContext';
import { buildSeasonsFromAioVideos } from '../utils/aioMetaMapper';
import { getDefaultSeasonNumber } from '../utils/seasonNumber';
import {
  mergeDetailSeasons,
  resolveActiveSeasonMedia,
} from '../utils/seasonMedia';
import {
  deriveContentAdvisories,
  extractExternalSiteLinks,
  formatAniListFormat,
  formatAniListSource,
  formatAniListStatus,
  formatAppleInformationRuntime,
  formatRuntimeLabel,
  formatSeasonYear,
} from '../utils/catalog';
import {
  deriveCommonSenseCardData,
  deriveRatingBoxLabel,
  deriveTomatometerCardData,
} from '../utils/detailFormatters';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText } from '../components/AnimeTitleText';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { DetailHeroSection } from '../components/DetailHeroSection';
import { DetailStickyHeader } from '../components/DetailStickyHeader';
import { motion } from 'framer-motion';
import { EpisodeCarousel } from '../components/EpisodeCarousel';
import { TrailersCarousel } from '../components/TrailersCarousel';
import { RatingsReviews } from '../components/RatingsReviews';
import { PersonAvatar } from '../components/PersonAvatar';
import { buildPersonProfilePath } from '../utils/castFilmography';
import {
  AboutSheetModal,
  AgeCheckIcon,
  TomatoScoreIcon,
  type AboutSheetKind,
} from '../components/AboutSheetModal';

const HUNTER_X_HUNTER_TMDB_ID = 46298;
const HUNTER_X_HUNTER_NEUTRAL_POSTER_URL =
  'https://image.tmdb.org/t/p/original/ueUhynUVf0JoKTB9qmay6hBaMU3.jpg';

function isHunterXHunter(anime: AnimeEntry): boolean {
  if (anime.tmdbId === HUNTER_X_HUNTER_TMDB_ID || anime.anilistId === 11061) return true;
  return [anime.title, anime.englishTitle, anime.romajiTitle, anime.nativeTitle]
    .filter((title): title is string => Boolean(title))
    .some((title) => {
      const normalized = title.toLowerCase().replace(/×/g, 'x').replace(/[^a-z0-9]/g, '');
      return normalized === 'hunterxhunter' || normalized === 'hunterxhunter2011';
    });
}

function logSeasonSwitch(
  season: SeasonData | undefined,
  anime: AnimeEntry,
  artwork?: TmdbArtworkSuccess | null,
) {
  const externalRatings = season?.externalRatings ?? (season?.seasonNumber === 1 ? anime.externalRatings : undefined);
  console.info('[SeasonSwitch]', {
    anilistId: season?.anilistId ?? anime.anilistId ?? (Number(anime.id) || null),
    malId: season?.malId ?? (season?.seasonNumber === 1 ? anime.malId : undefined) ?? null,
    tmdbId: season?.tmdbId ?? (season?.seasonNumber === 1 ? anime.tmdbId : undefined) ?? null,
    seasonNumber: season?.seasonNumber ?? 1,
    title: season?.title ?? anime.title,
    year: season?.releaseYear ?? (season?.seasonNumber === 1 ? anime.releaseYear : undefined) ?? null,
    ratings: {
      imdb: externalRatings?.imdb ?? null,
      tmdb: artwork?.voteAverage != null ? artwork.voteAverage : externalRatings?.tmdb ?? null,
      mal: externalRatings?.mal ?? null,
      rt: externalRatings?.rottenTomatoes ?? null,
      popcorn: externalRatings?.popcornmeter ?? null,
    },
    episodesCount: artwork?.episodeCount ?? season?.episodes?.length ?? 0,
    trailersCount: artwork?.videos?.length ?? season?.trailers?.length ?? 0,
  });
}

export function DetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    trendingAnime,
    getAnimeById,
    registerEntries,
    openPlayer,
    isInLibrary,
    toggleLibrary,
    isEpisodeWatched,
    toggleEpisodeWatched,
    isAuthenticated,
    currentUser,
    userProfile,
    settings,
    showToast,
  } = useAppState();

  const rawRouteAnime = (location.state as { anime?: AnimeEntry } | null)?.anime;
  const routeAnime = rawRouteAnime && (!id || rawRouteAnime.id === id) ? rawRouteAnime : undefined;
  const fallbackAnime = routeAnime ?? getAnimeById(id);
  const [anime, setAnime] = useState<AnimeEntry>(fallbackAnime);
  const [sequelChain, setSequelChain] = useState<AnimeEntry[]>([]);
  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);
  const [seasonAioMetaMap, setSeasonAioMetaMap] = useState<
    Record<string, AioMetaData | null>
  >({});
  const [aioMetaResolved, setAioMetaResolved] = useState(false);
  const [aioLogoFailed, setAioLogoFailed] = useState(false);
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [tvdbEpisodes, setTvdbEpisodes] = useState<EpisodeItem[] | null>(null);
  const [tmdbArtworkState, setTmdbArtworkState] = useState<{
    key: string;
    loading: boolean;
    data: TmdbArtworkSuccess | null;
  }>({ key: '', loading: false, data: null });
  const [malTrailersState, setMalTrailersState] = useState<{
    key: string;
    trailers: NonNullable<AnimeEntry['trailers']>;
  }>({ key: '', trailers: [] });
  const [malScoreState, setMalScoreState] = useState<{
    key: string;
    score: string | null;
  }>({ key: '', score: null });
  const [failedTmdbPosterUrl, setFailedTmdbPosterUrl] = useState<string | null>(null);
  const [failedTmdbLogoUrl, setFailedTmdbLogoUrl] = useState<string | null>(null);
  const tmdbRequestIdRef = useRef(0);
  const [stickyHeaderVisible, setStickyHeaderVisible] = useState(false);
  const heroContainerRef = useRef<HTMLDivElement>(null);
  const seasonFetchAbortRef = useRef<AbortController | null>(null);
  const animeRef = useRef(anime);
  animeRef.current = anime;
  const aioMetaRef = useRef<AioMetaData | null>(null);
  const anikuraMetaRef = useRef<AnikuraMetadata | null>(null);

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(() => {
    const rawSeason = searchParams.get('season');
    const fromUrl = rawSeason === null ? Number.NaN : Number(rawSeason);
    return Number.isInteger(fromUrl) && fromUrl >= 0
      ? fromUrl
      : getDefaultSeasonNumber(fallbackAnime.seasons ?? []);
  });
  const [seasonMenuOpen, setSeasonMenuOpen] = useState(false);
  const [activeAboutSheet, setActiveAboutSheet] = useState<AboutSheetKind | null>(null);

  useEffect(() => {
    const updateStickyHeader = () => {
      const heroEl = heroContainerRef.current;
      const heroHeight = heroEl?.offsetHeight ?? 680;
      const threshold = Math.min(460, Math.max(300, Math.round(heroHeight * 0.58)));
      setStickyHeaderVisible(window.scrollY > threshold);
    };

    updateStickyHeader();
    window.addEventListener('scroll', updateStickyHeader, { passive: true });
    window.addEventListener('resize', updateStickyHeader, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateStickyHeader);
      window.removeEventListener('resize', updateStickyHeader);
    };
  }, [id]);

  useEffect(() => {
    const closeAllMenus = () => {
      setSeasonMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAllMenus();
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-detail-menu]')) return;
      closeAllMenus();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  useEffect(() => {
    setAioLogoFailed(false);
    setBackgroundFailed(false);
  }, [selectedSeasonNum]);

  useEffect(() => {
    seasonFetchAbortRef.current?.abort();
    const base = routeAnime ?? getAnimeById(id);
    setAnime(base);
    setSequelChain([]);
    setAioMeta(null);
    aioMetaRef.current = null;
    anikuraMetaRef.current = null;
    animeRef.current = base;
    setSeasonAioMetaMap({});
    setAioMetaResolved(false);
    setAioLogoFailed(false);
    setBackgroundFailed(false);
    setTvdbEpisodes(null);
    setStickyHeaderVisible(false);
    const rawUrlSeason = new URLSearchParams(window.location.search).get('season');
    const urlSeason = rawUrlSeason === null ? Number.NaN : Number(rawUrlSeason);
    setSelectedSeasonNum(Number.isInteger(urlSeason) && urlSeason >= 0
      ? urlSeason
      : getDefaultSeasonNumber(base.seasons ?? []));
    setSeasonMenuOpen(false);
    setActiveAboutSheet(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    if (!id) {
      setAioMetaResolved(true);
      return;
    }

    const controller = new AbortController();
    let mounted = true;
    const numericId = Number(id);
    const hasNumericAniListId = Number.isInteger(numericId) && numericId > 0;

    fetchAioMeta(id, {
      title: base.title !== 'Unknown Anime' ? base.title : undefined,
      type: base.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!mounted || !meta) return;
        aioMetaRef.current = meta;
        setAioMeta(meta);
        setAioLogoFailed(false);
        const current = animeRef.current.id === id ? animeRef.current : base;
        const aioSeasons = buildSeasonsFromAioVideos(
          meta.videos,
          current.artTheme,
          `${current.episodeDurationMinutes || 24}m`,
          current.anikuraBanner || current.bannerImage || current.heroUrl
        );
        const anikuraSeasonOne = current.anikuraEpisodes
          ? current.seasons?.find((season) => season.seasonNumber === 1)
          : undefined;
        const mappedSeasons = aioSeasons.map((season) =>
          season.seasonNumber === 1 && anikuraSeasonOne
            ? { ...season, episodes: anikuraSeasonOne.episodes }
            : season
        );
        if (mappedSeasons.length > 0) {
          const rawRequestedSeason = new URLSearchParams(window.location.search).get('season');
          const requestedSeason = rawRequestedSeason === null ? Number.NaN : Number(rawRequestedSeason);
          setSelectedSeasonNum(Number.isInteger(requestedSeason) && mappedSeasons.some((season) => season.seasonNumber === requestedSeason)
            ? requestedSeason
            : getDefaultSeasonNumber(mappedSeasons));
        }
        const aioEnriched: AnimeEntry = {
          ...current,
          title: current.anikuraTitle || anikuraMetaRef.current?.title || meta.name || current.title,
          synopsis: current.isUpcoming
            ? current.synopsis
            : current.anikuraSynopsis || anikuraMetaRef.current?.synopsis || meta.description || current.synopsis,
          posterUrl: current.anikuraPoster || meta.poster || current.posterUrl,
          bannerImage: current.anikuraBanner || current.bannerImage || undefined,
          heroUrl: current.anikuraBanner || current.bannerImage || current.heroUrl || undefined,
          logoUrl: meta.logo || current.logoUrl,
          seasons: mappedSeasons.length > 0 ? mappedSeasons : current.seasons,
        };
        const merged = mergeAnikuraMetadataIntoAnimeEntry(
          aioEnriched,
          anikuraMetaRef.current,
          meta
        );
        animeRef.current = merged;
        setAnime(merged);
        registerEntries([merged]);
      })
      .catch(() => {
        // Fallback smoothly to AniList / local metadata
      })
      .finally(() => {
        if (mounted) setAioMetaResolved(true);
      });

    fetchAnikuraCatalog(
      {
        anikuraId: base.id === id ? base.anikuraId : undefined,
        kitsuId: base.id === id ? base.kitsuId : undefined,
        malId: base.id === id ? base.malId : undefined,
        anilistId: hasNumericAniListId ? numericId : base.id === id ? base.anilistId : undefined,
        tmdbId: base.id === id ? base.tmdbId : undefined,
        title: base.id === id && base.title !== 'Unknown Anime' ? base.title : undefined,
      },
      { signal: controller.signal }
    )
      .then((metadata) => {
        if (!mounted || !metadata) return;
        anikuraMetaRef.current = metadata;
        const current = animeRef.current.id === id ? animeRef.current : base;
        const merged = mergeAnikuraMetadataIntoAnimeEntry(
          current,
          metadata,
          aioMetaRef.current
        );
        animeRef.current = merged;
        setAnime(merged);
        registerEntries([merged]);
      })
      .catch(() => {
        // Anikura is an optional metadata source; keep the AniList/AIO fallback.
      });

    if (!hasNumericAniListId) {
      const routeMalId = base.malId || Number(id.replace(/^mal-/, ''));
      if (routeMalId > 0 && (base.isUpcoming || id.startsWith('mal-'))) {
        fetchTenraiAnimeByMalId(routeMalId, controller.signal, base)
          .then((fresh) => {
            if (!mounted || !fresh) return;
            const merged = { ...base, ...fresh, id: base.id, posterUrl: base.posterUrl || fresh.posterUrl, bannerImage: base.bannerImage || fresh.bannerImage, heroUrl: base.heroUrl || fresh.heroUrl };
            animeRef.current = merged;
            setAnime(merged);
            registerEntries([merged]);
          })
          .catch(() => {
            // The route-state or cached Tenrai entry remains usable offline.
          });
      }
      return () => {
        mounted = false;
        controller.abort();
      };
    }

    fetchAnimeById(numericId, controller.signal)
      .then(async (detailed) => {
        if (!mounted) return;
        const fallbackRelatedIds = trendingAnime
          .filter((item) => item.id !== detailed.id)
          .slice(0, 6)
          .map((item) => item.id);
        const hasPregroupedSequels = (base.seasons ?? []).some(
          (s) => Boolean(s.animeId && s.animeId !== base.id)
        );
        const live = animeRef.current.id === base.id ? animeRef.current : base;
        const anikuraMeta = anikuraMetaRef.current;
        const anikuraPoster =
          anikuraMeta?.poster || live.anikuraPoster || detailed.anikuraPoster || base.anikuraPoster;
        const anikuraBanner =
          anikuraMeta?.banner || live.anikuraBanner || detailed.anikuraBanner || base.anikuraBanner;
        const enrichedBase = {
          ...detailed,
          malId: detailed.malId || base.malId || live.malId,
          anilistId: detailed.anilistId || base.anilistId || numericId,
          kitsuId: detailed.kitsuId || base.kitsuId || live.kitsuId,
          tmdbId: detailed.tmdbId || base.tmdbId || live.tmdbId,
          anikuraId: anikuraMeta?.anikuraId || detailed.anikuraId || base.anikuraId || live.anikuraId,
          anikuraPoster,
          anikuraBanner,
          anikuraEpisodes: detailed.anikuraEpisodes || base.anikuraEpisodes || live.anikuraEpisodes,
          anikuraTitle: anikuraMeta?.title || detailed.anikuraTitle || base.anikuraTitle,
          anikuraSynopsis: anikuraMeta?.synopsis || detailed.anikuraSynopsis || base.anikuraSynopsis,
          posterUrl: anikuraPoster || detailed.posterUrl,
          bannerImage: anikuraBanner || undefined,
          heroUrl: anikuraBanner || undefined,
          seasons: base.anikuraEpisodes || live.anikuraEpisodes
            ? (live.seasons || base.seasons)
            : hasPregroupedSequels
            ? [
                {
                  ...((detailed.seasons ?? []).find((season) => season.seasonNumber === 1) ??
                    (base.seasons ?? []).find((season) => season.seasonNumber === 1) ?? {
                      seasonNumber: 1,
                      label: 'Season 1',
                      episodes: [],
                    }),
                  animeId: detailed.id,
                  title: detailed.title,
                  synopsis: detailed.synopsis,
                  posterUrl: anikuraPoster || detailed.posterUrl,
                  heroImageUrl: anikuraBanner || undefined,
                },
                ...(base.seasons ?? []).slice(1),
              ]
            : detailed.seasons,
          relatedIds:
            (detailed.relatedIds ?? []).length > 0
              ? detailed.relatedIds
              : fallbackRelatedIds,
        };
        const mergedBase = mergeAnikuraMetadataIntoAnimeEntry(
          enrichedBase,
          anikuraMetaRef.current,
          aioMetaRef.current
        );
        const enriched: AnimeEntry = base.isUpcoming
          ? {
              ...mergedBase,
              title: base.title || mergedBase.title,
              englishTitle: base.englishTitle || mergedBase.englishTitle,
              romajiTitle: base.romajiTitle || mergedBase.romajiTitle,
              nativeTitle: base.nativeTitle || mergedBase.nativeTitle,
              synopsis: base.synopsis,
              genres: base.upcoming?.genres.length ? base.upcoming.genres : base.genres,
              genre: base.upcoming?.genres[0] || base.genre,
              rawFormat: base.upcoming?.format || base.rawFormat,
              mediaFormat: base.mediaFormat || mergedBase.mediaFormat,
              releaseYear: base.releaseYear || mergedBase.releaseYear,
              season: base.upcoming?.season || base.season,
              source: base.upcoming?.source || base.source,
              status: 'Not yet aired',
              rating: base.upcoming?.rating || 'Unknown',
              studio: base.upcoming?.studios.join(', ') || 'Unknown',
              averageScore: base.averageScore ?? mergedBase.averageScore,
              totalEpisodes: base.upcoming?.episodes,
              isUpcoming: true,
              upcoming: base.upcoming,
            }
          : mergedBase;
        animeRef.current = enriched;
        setAnime(enriched);
        registerEntries([enriched]);

        fetchSequelChain(enriched, controller.signal)
          .then((chain) => {
            if (!mounted || chain.length === 0) return;
            setSequelChain(chain);
            registerEntries(chain);

            for (const sequelEntry of chain.slice(1)) {
              fetchAioMeta(sequelEntry.id, {
                title: sequelEntry.title,
                type: sequelEntry.mediaFormat === 'MOVIE' ? 'movie' : 'series',
                signal: controller.signal,
              })
                .then((seqMeta) => {
                  if (!mounted) return;
                  setSeasonAioMetaMap((prev) => ({
                    ...prev,
                    [sequelEntry.id]: seqMeta ?? null,
                  }));
                })
                .catch(() => {
                  if (!mounted) return;
                  setSeasonAioMetaMap((prev) => ({
                    ...prev,
                    [sequelEntry.id]: prev[sequelEntry.id] ?? null,
                  }));
                });

              fetchAnikuraCatalog({
                anilistId: Number(sequelEntry.id),
                kitsuId: sequelEntry.kitsuId,
                malId: sequelEntry.malId,
                tmdbId: sequelEntry.tmdbId,
                anikuraId: sequelEntry.anikuraId,
                title: sequelEntry.title,
              }, { signal: controller.signal })
                .then((metadata) => {
                  if (!mounted || !metadata) return;
                  const seasonWithMetadata = mergeAnikuraMetadataIntoAnimeEntry(sequelEntry, metadata, null);
                  setSequelChain((prev) => prev.map((item) => item.id === sequelEntry.id ? seasonWithMetadata : item));
                  registerEntries([seasonWithMetadata]);
                })
                .catch(() => {
                  // AniList sequel details remain the season-specific fallback.
                });
            }
          })
          .catch(() => {
            // Keep base season if sequel chain fails
          });

        if (detailed.mediaFormat !== 'MOVIE') {
          try {
            const csvMap = await loadAniListToTvdbMap(controller.signal);
            const tvdbId = csvMap[String(numericId)]?.tvdbId;
            if (tvdbId && mounted) {
              const eps = await fetchTvdbSeriesEpisodes(
                tvdbId,
                detailed.artTheme,
                `${detailed.episodeDurationMinutes || 24}m`,
                detailed.heroUrl || detailed.posterUrl,
                controller.signal
              );
              if (mounted && eps.length > 0) {
                setTvdbEpisodes(eps);
              }
            }
          } catch {
            // Keep AIO Metadata / AniList fallback cleanly
          }
        }
      })
      .catch(() => {
        // Keep base entry if network unavailable
      });

    return () => {
      mounted = false;
      controller.abort();
      seasonFetchAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const aioSeasons =
    aioMeta && aioMeta.videos.length > 0
      ? buildSeasonsFromAioVideos(
          aioMeta.videos,
          anime.artTheme,
          `${anime.episodeDurationMinutes || 24}m`,
          anime.anikuraBanner || anime.bannerImage || anime.heroUrl || undefined
        )
      : [];

  const availableSeasons = mergeDetailSeasons({
    baseAnime: anime,
    baseAioMeta: aioMeta,
    aioSeasons,
    sequelChain,
    seasonAioMetaMap,
  });

  const currentSeason =
    availableSeasons.find((s) => s.seasonNumber === selectedSeasonNum) ??
    availableSeasons.find((s) => s.seasonNumber === 1) ??
    availableSeasons.find((s) => s.seasonNumber > 0);

  useEffect(() => {
    const targetId = currentSeason?.animeId;
    if (!targetId || targetId === anime.id) return;
    if (Object.prototype.hasOwnProperty.call(seasonAioMetaMap, targetId)) return;

    const controller = new AbortController();
    let mounted = true;
    fetchAioMeta(targetId, {
      title: currentSeason.title || anime.title,
      type: 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!mounted) return;
        setSeasonAioMetaMap((prev) => ({
          ...prev,
          [targetId]: meta ?? null,
        }));
      })
      .catch(() => {
        if (!mounted) return;
        setSeasonAioMetaMap((prev) => ({
          ...prev,
          [targetId]: null,
        }));
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [currentSeason?.animeId, currentSeason?.title, anime.id, anime.title, seasonAioMetaMap]);

  const activeSeasonMedia = resolveActiveSeasonMedia({
    baseAnime: anime,
    baseAioMeta: aioMeta,
    currentSeason,
    sequelChain,
    seasonAioMetaMap,
    logoFailed: aioLogoFailed,
  });

  const activeSeasonNumber = currentSeason?.seasonNumber ?? 1;
  const activeSeasonAnime =
    sequelChain.find((entry) => entry.id === activeSeasonMedia.effectiveAnimeId) || anime;
  const isUpcomingEntry = Boolean(anime.isUpcoming);
  const isMovie = anime.mediaFormat === 'MOVIE';
  const isNonBaseSeason = activeSeasonNumber !== 1 || Boolean(currentSeason?.isSpecials);
  const activeThumbsKey = `${activeSeasonAnime.id}:${isMovie ? 'movie' : activeSeasonNumber}`;
  const isTmdbArtworkForCurrent = tmdbArtworkState.key === activeThumbsKey;
  const activeTmdbArtwork =
    isTmdbArtworkForCurrent && tmdbArtworkState.data?.ok
      ? tmdbArtworkState.data
      : null;
  const isSeasonSwitchingLoading =
    isTmdbArtworkForCurrent && tmdbArtworkState.loading && isNonBaseSeason;
  const activeSeasonTitle = currentSeason?.title || activeTmdbArtwork?.seasonName || activeSeasonMedia.title;
  const activeNativeTitle = activeTmdbArtwork?.nativeTitle || currentSeason?.nativeTitle ||
    (activeSeasonAnime.id !== anime.id || activeSeasonNumber === 1 ? activeSeasonAnime.nativeTitle : undefined);
  const activeDescription = isUpcomingEntry
    ? anime.synopsis || ''
    : activeTmdbArtwork?.overview || activeSeasonMedia.description;
  const activeReleaseYear = isUpcomingEntry
    ? anime.upcoming?.releaseDateLabel || 'Release date TBA'
    : activeTmdbArtwork?.airDate?.slice(0, 4) || activeSeasonMedia.releaseYear;
  const activeEpisodeDuration = activeTmdbArtwork?.runtime || currentSeason?.runtimeMinutes ||
    activeSeasonMedia.episodeDurationMinutes;
  const rawDuration = activeEpisodeDuration || currentSeason?.episodes[0]?.duration || '';
  const runtimeLabel = rawDuration
    ? formatRuntimeLabel(rawDuration)
    : 'Runtime unavailable';
  const episodeLengthLabel = rawDuration
    ? formatAppleInformationRuntime(rawDuration)
    : 'Unavailable';
  const activeMalTrailersKey = `${activeSeasonAnime.id}:${isMovie ? 'movie' : activeSeasonNumber}`;
  const activeMalScore =
    malScoreState.key === activeMalTrailersKey ? malScoreState.score : null;
  const activeAnilistId =
    activeSeasonAnime.anilistId ||
    currentSeason?.anilistId ||
    (Number.isSafeInteger(Number(activeSeasonAnime.id)) && Number(activeSeasonAnime.id) > 0
      ? Number(activeSeasonAnime.id)
      : undefined) ||
    anime.anilistId;
  const activeMalId =
    currentSeason?.malId ||
    activeSeasonAnime.malId ||
    anime.malId;
  const activeExternalRatings = {
    ...(activeSeasonMedia.externalRatings || {}),
    ...(activeMalScore && !activeSeasonMedia.externalRatings?.mal
      ? { mal: activeMalScore }
      : {}),
    ...(activeTmdbArtwork?.voteAverage != null && activeTmdbArtwork.voteAverage > 0
      ? { tmdb: `${activeTmdbArtwork.voteAverage.toFixed(1)}/10` }
      : {}),
  };
  const displayTitle = getAnimeDisplayTitle(
    {
      ...activeSeasonAnime,
      title: activeSeasonTitle,
      englishTitle: currentSeason?.englishTitle || activeSeasonAnime.englishTitle || activeSeasonTitle,
      romajiTitle: activeSeasonAnime.romajiTitle || activeSeasonTitle,
      nativeTitle: activeNativeTitle || activeSeasonTitle,
    },
    settings.titleLanguage
  );
  const getSeasonDisplayTitle = (season: (typeof availableSeasons)[number]) => {
    const seasonAnime =
      sequelChain.find((entry) => entry.id === (season.animeId || season.id)) || anime;
    const seasonTitle = season.title || seasonAnime.title;
    return getAnimeDisplayTitle(
      {
        ...seasonAnime,
        title: seasonTitle,
        ...(season.isSpecials ? {
          englishTitle: seasonTitle,
          romajiTitle: seasonTitle,
          nativeTitle: seasonTitle,
        } : {}),
      },
      settings.titleLanguage
    );
  };
  const hasAioSeasonVideos = activeSeasonMedia.hasAioVideos;

  const baseEpisodes =
    activeSeasonNumber === 1 &&
    aioSeasons.length === 0 &&
    tvdbEpisodes &&
    tvdbEpisodes.length > 0
      ? tvdbEpisodes
      : currentSeason?.episodes ?? [];

  const tmdbEpisodeMap = useMemo(() => {
    const map = new Map<number, TmdbArtworkSuccess['episodes'][number]>();
    if (!activeTmdbArtwork) return map;
    for (const ep of activeTmdbArtwork.episodes) {
      map.set(ep.episode_number, ep);
    }
    return map;
  }, [activeTmdbArtwork]);

  const movieMinuteLabel = (() => {
    const minutes =
      activeTmdbArtwork?.episodes[0]?.runtime ??
      (typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0
        ? Math.round(rawDuration)
        : undefined);
    if (minutes && minutes > 0) return `${minutes}m`;
    if (typeof rawDuration === 'string' && /^\d+m$/i.test(rawDuration.trim())) {
      return rawDuration.trim().toLowerCase();
    }
    return runtimeLabel;
  })();

  const movieHeroBackdrop =
    activeSeasonMedia.heroImageUrl &&
    activeSeasonMedia.heroImageUrl !== activeSeasonMedia.posterUrl
      ? activeSeasonMedia.heroImageUrl
      : undefined;

  const displayedEpisodes: EpisodeItem[] = isMovie
    ? [
        {
          number: 1,
          title: activeTmdbArtwork?.episodes[0]?.name || displayTitle,
          duration: movieMinuteLabel,
          description:
            activeTmdbArtwork?.episodes[0]?.overview ||
            activeSeasonMedia.description ||
            anime.synopsis ||
            '',
          imageUrl:
            activeTmdbArtwork?.episodes[0]?.stillUrl ||
            movieHeroBackdrop ||
            activeTmdbArtwork?.posterUrl ||
            activeSeasonMedia.posterUrl,
          airDate: activeTmdbArtwork?.episodes[0]?.air_date ?? undefined,
          voteAverage: activeTmdbArtwork?.episodes[0]?.vote_average ?? undefined,
          artTheme: anime.artTheme,
        },
      ]
    : baseEpisodes.map((ep) => {
        const tmdbEp = tmdbEpisodeMap.get(ep.number);
        return tmdbEp
          ? {
              ...ep,
              title: tmdbEp.name || ep.title,
              description: tmdbEp.overview || ep.description,
              imageUrl: tmdbEp.stillUrl || ep.imageUrl,
              duration:
                tmdbEp.runtime && tmdbEp.runtime > 0
                  ? `${tmdbEp.runtime}m`
                  : ep.duration,
              airDate: tmdbEp.air_date ?? undefined,
              voteAverage: tmdbEp.vote_average ?? undefined,
            }
          : ep;
      });

  const finalDisplayedEpisodes: EpisodeItem[] = (() => {
    if (isMovie) return displayedEpisodes;
    // A TMDB season endpoint is authoritative and already season-scoped; never merge another
    // season's fallback entries into its episode list.
    if (activeTmdbArtwork && activeTmdbArtwork.episodes.length > 0) {
      return activeTmdbArtwork.episodes.map((tmdbEp) => ({
        number: tmdbEp.episode_number,
        title: tmdbEp.name || `Episode ${tmdbEp.episode_number}`,
        duration: tmdbEp.runtime && tmdbEp.runtime > 0 ? `${tmdbEp.runtime}m` : 'Runtime unavailable',
        description: tmdbEp.overview,
        imageUrl: tmdbEp.stillUrl || activeSeasonMedia.posterUrl,
        airDate: tmdbEp.air_date ?? undefined,
        voteAverage: tmdbEp.vote_average ?? undefined,
        artTheme: anime.artTheme,
      }));
    }
    if (hasAioSeasonVideos && baseEpisodes.length > 0) return displayedEpisodes;
    if (displayedEpisodes.length >= 12) return displayedEpisodes;
    return Array.from({ length: 12 }, (_, idx) => {
      if (displayedEpisodes[idx]) return displayedEpisodes[idx];
      const epNum = idx + 1;
      const template = displayedEpisodes[0];
      return {
        number: epNum,
        title: `Episode ${epNum}`,
        duration: template?.duration || '24m',
        description: template?.description || activeSeasonMedia.description || '',
        imageUrl:
          template?.imageUrl ||
          activeSeasonMedia.heroImageUrl ||
          activeSeasonMedia.posterUrl,
        artTheme: anime.artTheme,
      };
    });
  })();

  const activeEpisodeCount = isUpcomingEntry
    ? anime.upcoming?.episodes
    : activeTmdbArtwork?.episodeCount ?? activeSeasonMedia.totalEpisodes ?? finalDisplayedEpisodes.length;
  const showEpisodesSection = !isUpcomingEntry && (isSeasonSwitchingLoading || finalDisplayedEpisodes.length > 0);

  const activeMalTrailers =
    malTrailersState.key === activeMalTrailersKey ? malTrailersState.trailers : [];
  const tmdbTrailers = activeTmdbArtwork?.videos
    ? activeTmdbArtwork.videos.map((v) => ({
        id: `tmdb-${v.key}`,
        key: v.key,
        site: v.site,
        title: v.name,
        type: v.type,
        duration: v.duration,
        official: v.official,
        publishedAt: v.published_at ?? undefined,
        thumbnailUrl: v.thumbnailUrl,
        url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.key)}`,
      }))
    : [];
  const tenraiTrailerId = anime.upcoming?.trailerYoutubeId;
  const tenraiTrailers = tenraiTrailerId && /^[A-Za-z0-9_-]{11}$/.test(tenraiTrailerId)
    ? [{
        id: `tenrai-${tenraiTrailerId}`,
        key: tenraiTrailerId,
        site: 'YouTube',
        title: `${displayTitle} trailer`,
        url: `https://www.youtube.com/watch?v=${encodeURIComponent(tenraiTrailerId)}`,
        thumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(tenraiTrailerId)}/hqdefault.jpg`,
      }]
    : [];
  const trailers = mergeUniqueTrailers(
    tmdbTrailers,
    activeMalTrailers,
    tenraiTrailers,
    currentSeason?.trailers,
    activeSeasonMedia.trailers,
    activeSeasonAnime.id !== anime.id || activeSeasonNumber === 1
      ? activeSeasonAnime.trailers
      : undefined,
  );

  const primaryRelated = anime.relatedItems ?? [];
  const seenRelatedIds = new Set<string>([anime.id, ...primaryRelated.map((r) => r.id)]);
  const fallbackRelated = trendingAnime
    .filter((item) => !seenRelatedIds.has(item.id))
    .slice(0, Math.max(0, 8 - primaryRelated.length))
    .map((item) => ({
      id: item.id,
      title: item.title,
      nativeTitle: item.nativeTitle || item.subtitle || item.genre,
      posterUrl: item.posterUrl,
      artTheme: item.artTheme,
      genre: item.genre,
    }));
  const relatedCards = [...primaryRelated, ...fallbackRelated];

  const effectiveGenres = isUpcomingEntry && anime.upcoming?.genres.length
    ? anime.upcoming.genres
    : activeSeasonMedia.genres;
  const aboutGenres = effectiveGenres.map((g) => g.toUpperCase()).join(', ');
  const externalSiteLinks = extractExternalSiteLinks(activeSeasonMedia.externalLinks);

  const commonSenseData = deriveCommonSenseCardData({
    rating: activeSeasonMedia.rating,
    genres: effectiveGenres,
    contentAdvisories: activeSeasonMedia.contentAdvisories,
  });
  const tomatometerData = deriveTomatometerCardData({
    rottenTomatoes: activeExternalRatings.rottenTomatoes,
  });

  const handleSelectSeason = (season: (typeof availableSeasons)[number]) => {
    const targetAnimeId = season.id || season.animeId || anime.id;
    const targetSeasonAnime = sequelChain.find((entry) => entry.id === targetAnimeId) || anime;
    logSeasonSwitch(season, targetSeasonAnime);
    setSelectedSeasonNum(season.seasonNumber);
    const nextParams = new URLSearchParams(searchParams);
    if (season.seasonNumber === 1) nextParams.delete('season');
    else nextParams.set('season', String(season.seasonNumber));
    setSearchParams(nextParams, { replace: true });
    setSeasonMenuOpen(false);
    setAioLogoFailed(false);
    setBackgroundFailed(false);

    const targetId = season.id || season.animeId || anime.id;
    seasonFetchAbortRef.current?.abort();
    const controller = new AbortController();
    seasonFetchAbortRef.current = controller;

    // Trigger a fresh /api/meta/{new_season_id} call on every season switch
    fetchAioMeta(targetId, {
      title: season.title || anime.title,
      type: anime.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (controller.signal.aborted) return;
        if (targetId === anime.id) {
          if (meta) setAioMeta(meta);
        } else {
          setSeasonAioMetaMap((prev) => ({
            ...prev,
            [targetId]: meta ?? null,
          }));
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        if (targetId !== anime.id) {
          setSeasonAioMetaMap((prev) => ({
            ...prev,
            [targetId]: prev[targetId] ?? null,
          }));
        }
      });

    // Also refresh AniList season entry so cast, ratings, synopsis, and artwork stay fresh
    const numericTargetId = Number(targetId);
    if (Number.isInteger(numericTargetId) && numericTargetId > 0) {
      fetchAnimeById(numericTargetId, controller.signal)
        .then(async (seasonDetail) => {
          if (controller.signal.aborted) return;
          let seasonEntry = seasonDetail;
          try {
            const metadata = await fetchAnikuraCatalog({
              anikuraId: targetId === anime.id ? anime.anikuraId : undefined,
              kitsuId: targetId === anime.id ? anime.kitsuId : undefined,
              malId: targetId === anime.id ? anime.malId : undefined,
              anilistId: numericTargetId,
              tmdbId: targetId === anime.id ? anime.tmdbId : undefined,
              title: season.title || seasonDetail.title,
            }, { signal: controller.signal });
            if (metadata && !controller.signal.aborted) {
              seasonEntry = mergeAnikuraMetadataIntoAnimeEntry(seasonDetail, metadata, null);
            }
          } catch {
            // AniList detail remains a complete season-specific fallback.
          }
          if (controller.signal.aborted) return;
          registerEntries([seasonEntry]);
          if (targetId === anime.id) {
            setAnime((prev) => ({
              ...seasonEntry,
              seasons: prev.seasons,
              relatedIds:
                (seasonEntry.relatedIds ?? []).length > 0
                  ? seasonEntry.relatedIds
                  : prev.relatedIds,
            }));
          } else {
            setSequelChain((prev) => {
              const baseList = prev.length > 0 ? prev : [anime];
              const idx = baseList.findIndex((item) => item.id === seasonEntry.id);
              if (idx >= 0) {
                const next = [...baseList];
                next[idx] = seasonEntry;
                return next;
              }
              return [...baseList, seasonEntry];
            });
          }
        })
        .catch(() => {
          // Keep fallback metadata smoothly
        });
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      showToast(`Copied link to ${displayTitle}`);
    } catch {
      showToast(`Ready to share ${displayTitle}`);
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const handleCopyTrailerUrl = async (url?: string, title?: string) => {
    if (!url) return;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
      showToast(`Copied trailer link${title ? ` for ${title}` : ''}`);
    } catch {
      showToast('Trailer link ready');
    }
  };


  // Single source of truth for active season artwork resolution.
  const selectedAnimeId = activeSeasonAnime.id;
  const selectedSeasonNumber = activeSeasonNumber;
  const selectedMediaType = normalizeMediaType(
    activeSeasonAnime.mediaFormat ||
      activeSeasonAnime.rawFormat ||
      anime.mediaFormat ||
      anime.rawFormat
  );
  const activeIsBase = selectedAnimeId === anime.id;

  const detailArtworkRequest = useMemo<ArtworkResolveRequest | null>(() => {
    if (!anime?.id || anime.title === 'Unknown Anime') return null;
    const numericActiveId = Number(selectedAnimeId);
    return {
      selectedAnimeId,
      selectedSeasonNumber: selectedMediaType === 'movie' ? 1 : selectedSeasonNumber,
      selectedMediaType,
      tmdbId: activeSeasonAnime.tmdbId || anime.tmdbId,
      kitsuId: activeSeasonAnime.kitsuId || (activeIsBase ? anime.kitsuId : undefined),
      malId: activeSeasonAnime.malId || (activeIsBase ? anime.malId : undefined),
      anilistId:
        activeSeasonAnime.anilistId ||
        (activeIsBase ? anime.anilistId : undefined) ||
        (Number.isSafeInteger(numericActiveId) && numericActiveId > 0 ? numericActiveId : undefined),
      anikuraId: activeSeasonAnime.anikuraId || (activeIsBase ? anime.anikuraId : undefined),
      format:
        activeSeasonAnime.mediaFormat ||
        activeSeasonAnime.rawFormat ||
        (activeIsBase ? anime.mediaFormat || anime.rawFormat : undefined),
      title: activeSeasonAnime.title || (activeIsBase ? anime.title : currentSeason?.title),
      nativeTitle: activeSeasonAnime.nativeTitle || (activeIsBase ? anime.nativeTitle : undefined),
      year: activeSeasonAnime.releaseYear || (activeIsBase ? anime.releaseYear : undefined),
    };
  }, [
    anime?.id,
    anime?.tmdbId,
    anime?.kitsuId,
    anime?.malId,
    anime?.anilistId,
    anime?.anikuraId,
    anime?.mediaFormat,
    anime?.rawFormat,
    anime?.title,
    anime?.nativeTitle,
    anime?.releaseYear,
    selectedAnimeId,
    selectedSeasonNumber,
    selectedMediaType,
    activeIsBase,
    activeSeasonAnime.tmdbId,
    activeSeasonAnime.kitsuId,
    activeSeasonAnime.malId,
    activeSeasonAnime.anilistId,
    activeSeasonAnime.anikuraId,
    activeSeasonAnime.mediaFormat,
    activeSeasonAnime.rawFormat,
    activeSeasonAnime.title,
    activeSeasonAnime.nativeTitle,
    activeSeasonAnime.releaseYear,
    currentSeason?.title,
  ]);

  const resolvedDetailArtwork = useResolvedArtwork(detailArtworkRequest);

  useEffect(() => {
    if (!detailArtworkRequest) {
      setTmdbArtworkState({ key: '', loading: false, data: null });
      return;
    }
    const controller = new AbortController();
    const requestId = ++tmdbRequestIdRef.current;
    const isReqMovie = detailArtworkRequest.selectedMediaType === 'movie';
    const requestKey = `${detailArtworkRequest.selectedAnimeId}:${
      isReqMovie ? 'movie' : detailArtworkRequest.selectedSeasonNumber
    }`;

    // Immediately clear previous season poster, episodes, and trailers into dark skeleton state.
    setFailedTmdbPosterUrl(null);
    setFailedTmdbLogoUrl(null);
    setTmdbArtworkState({ key: requestKey, loading: true, data: null });

    const firstEpNumber =
      currentSeason?.episodes?.[0]?.number && currentSeason.episodes[0].number > 1
        ? currentSeason.episodes[0].number
        : undefined;

    void fetchTmdbDetailArtwork({
      mediaType: isReqMovie ? 'movie' : 'tv',
      tmdbId: detailArtworkRequest.tmdbId,
      kitsuId: detailArtworkRequest.kitsuId,
      malId: detailArtworkRequest.malId,
      anilistId: detailArtworkRequest.anilistId,
      anikuraId: detailArtworkRequest.anikuraId,
      format: detailArtworkRequest.format,
      title: detailArtworkRequest.title,
      nativeTitle: detailArtworkRequest.nativeTitle,
      seasonTitle: currentSeason?.title || currentSeason?.label,
      year: detailArtworkRequest.year,
      seasonNumber: isReqMovie ? undefined : detailArtworkRequest.selectedSeasonNumber,
      episodeRangeStart: isReqMovie ? undefined : firstEpNumber,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || tmdbRequestIdRef.current !== requestId) return;
      logSeasonSwitch(currentSeason, activeSeasonAnime, result?.ok ? result : null);
      if (!result || !result.ok) {
        setTmdbArtworkState({ key: requestKey, loading: false, data: null });
        return;
      }
      setTmdbArtworkState({ key: requestKey, loading: false, data: result });
    });
    return () => controller.abort();
  }, [detailArtworkRequest, currentSeason?.title, currentSeason?.label]);

  useEffect(() => {
    const malIds = Array.from(
      new Set(
        [
          (activeSeasonNumber === 1 || activeSeasonAnime.id !== anime.id)
            ? activeSeasonAnime.malId
            : undefined,
        ].filter(
          (value): value is number =>
            typeof value === 'number' && Number.isSafeInteger(value) && value > 0
        )
      )
    );
    if (malIds.length === 0) {
      setMalTrailersState({ key: activeMalTrailersKey, trailers: [] });
      return;
    }

    const controller = new AbortController();
    Promise.all(
      malIds.map((malId) => fetchMalAnimeTrailers(malId, { signal: controller.signal }))
    ).then((lists) => {
      if (controller.signal.aborted) return;
      setMalTrailersState({
        key: activeMalTrailersKey,
        trailers: mergeUniqueTrailers(...lists),
      });
    });

    return () => controller.abort();
  }, [activeMalTrailersKey, activeSeasonAnime.malId, anime.malId]);

  useEffect(() => {
    const malId = activeMalId;
    if (!malId || activeSeasonMedia.externalRatings?.mal) {
      setMalScoreState({ key: activeMalTrailersKey, score: null });
      return;
    }

    const controller = new AbortController();
    fetchMalAnimeScore(malId, { signal: controller.signal }).then((score) => {
      if (controller.signal.aborted) return;
      setMalScoreState({ key: activeMalTrailersKey, score });
    });

    return () => controller.abort();
  }, [activeMalTrailersKey, activeMalId, activeSeasonMedia.externalRatings?.mal]);

  const seasonFallbackBackdrop = !backgroundFailed
    ? activeSeasonMedia.heroImageUrl || undefined
    : undefined;
  const seasonFallbackPoster = !backgroundFailed
    ? activeSeasonMedia.posterUrl || undefined
    : undefined;
  const activeTmdbPosterUrl =
    activeTmdbArtwork?.posterUrl && activeTmdbArtwork.posterUrl !== failedTmdbPosterUrl
      ? activeTmdbArtwork.posterUrl
      : undefined;
  const activeTmdbLogoUrl =
    activeTmdbArtwork?.logoUrl && activeTmdbArtwork.logoUrl !== failedTmdbLogoUrl
      ? activeTmdbArtwork.logoUrl
      : undefined;
  const hunterXHunterPosterUrl =
    isHunterXHunter(anime) || isHunterXHunter(activeSeasonAnime)
      ? HUNTER_X_HUNTER_NEUTRAL_POSTER_URL
      : undefined;
  const detailHeroUrl =
    (resolvedDetailArtwork.isLoading || isSeasonSwitchingLoading) && isNonBaseSeason
      ? undefined
      : hunterXHunterPosterUrl && hunterXHunterPosterUrl !== failedTmdbPosterUrl
        ? hunterXHunterPosterUrl
        : activeTmdbPosterUrl ||
          resolvedDetailArtwork.heroUrl ||
          seasonFallbackBackdrop ||
          seasonFallbackPoster;
  const originalTitleLogoCandidate = !aioLogoFailed
    ? aioMeta?.logo || anime.logoUrl || undefined
    : undefined;
  const originalTitleLogoUrl =
    originalTitleLogoCandidate &&
    ![
      aioMeta?.poster,
      anime.posterUrl,
      anime.anikuraPoster,
      activeSeasonMedia.posterUrl,
    ].includes(originalTitleLogoCandidate)
      ? originalTitleLogoCandidate
      : undefined;
  const detailTitleLogoUrl: string | undefined =
    ((resolvedDetailArtwork.isLoading || isSeasonSwitchingLoading) && isNonBaseSeason
      ? ''
      : activeTmdbLogoUrl ||
        resolvedDetailArtwork.logoUrl ||
        activeSeasonMedia.logoUrl ||
        originalTitleLogoUrl) || undefined;
  const seasonLibraryId =
    activeSeasonAnime.id !== anime.id
      ? activeSeasonAnime.id
      : activeSeasonNumber !== 1 && !isMovie
        ? `${anime.id}:s${activeSeasonNumber}`
        : anime.id;
  const inLibrary = isInLibrary(seasonLibraryId);
  const fullPageAmbient = settings.fullPageAmbientColors;
  const playerTargetAnimeId = activeSeasonMedia.effectiveAnimeId;
  const playerTargetSeasonNum =
    playerTargetAnimeId !== anime.id ? 1 : activeSeasonNumber;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-black pb-16 text-white">
      {/* Feature 2: Sticky Glassmorphism Header on Scroll */}
      <DetailStickyHeader
        visible={stickyHeaderVisible}
        title={displayTitle}
        logoUrl={detailTitleLogoUrl}
        inList={inLibrary}
        onBack={handleBack}
        onToggleList={() => {
          if (seasonLibraryId !== anime.id && seasonLibraryId.includes(':s')) {
            registerEntries([
              {
                ...anime,
                id: seasonLibraryId,
                title: displayTitle,
                posterUrl: detailHeroUrl || activeSeasonMedia.posterUrl || anime.posterUrl,
                heroUrl: detailHeroUrl || anime.heroUrl,
              },
            ]);
          }
          toggleLibrary(seasonLibraryId, displayTitle);
        }}
      />

      {/* 1. Apple TV iOS 26 In-Depth Atmospheric Hero */}
      <div ref={heroContainerRef} className="relative z-10">
        <DetailHeroSection
          key={anime.id}
          anime={anime}
          resolvedId={activeSeasonMedia.effectiveAnimeId}
          resolvedTitle={displayTitle}
          resolvedSubtitle={activeNativeTitle || ''}
          resolvedDescription={activeDescription}
          resolvedReleaseYear={activeReleaseYear}
          resolvedGenres={effectiveGenres}
          resolvedStatus={isUpcomingEntry ? 'Coming soon' : activeSeasonMedia.status ?? ''}
          resolvedRating={isUpcomingEntry ? anime.upcoming?.rating || 'Unknown' : activeSeasonMedia.rating ?? ''}
          isUpcoming={isUpcomingEntry}
          onToggleSchedule={isUpcomingEntry ? () => {
            toggleLibrary(anime.id, displayTitle);
            if (isAuthenticated) {
              showToast(inLibrary
                ? 'Removed from your schedule.'
                : "Added to your schedule — you'll see it in your Notifications when it airs.");
            }
          } : undefined}
          resolvedAverageScore={activeSeasonMedia.averageScore}
          resolvedMalId={activeMalId}
          resolvedAnilistId={activeAnilistId}
          resolvedExternalRatings={activeExternalRatings}
          resolvedTmdbVoteAverage={activeTmdbArtwork?.voteAverage}
          resolvedWriterCredit={activeSeasonMedia.writer || activeSeasonMedia.director}
          heroImageUrl={detailHeroUrl}
          logoUrl={detailTitleLogoUrl}
          logoAspectRatio={resolvedDetailArtwork.logoAspectRatio}
          usingParentLogoFallback={activeSeasonMedia.usingParentLogoFallback}
          aioMetaResolved={aioMetaResolved}
          isHeroLoading={(resolvedDetailArtwork.isLoading || isSeasonSwitchingLoading) && isNonBaseSeason}
          runtimeLabel={runtimeLabel}
          currentSeasonNumber={activeSeasonNumber}
          isSpecialsSeason={Boolean(currentSeason?.isSpecials || activeSeasonNumber === 0)}
          firstEpisodeNumber={finalDisplayedEpisodes[0]?.number ?? 1}
          seasonEpisodeNumbers={finalDisplayedEpisodes.map((ep) => ep.number)}
          hideTopNav={stickyHeaderVisible}
          onReport={() => showToast(`Reported an issue with ${displayTitle}`)}
          onBackgroundError={() => {
            if (detailHeroUrl === HUNTER_X_HUNTER_NEUTRAL_POSTER_URL) {
              setFailedTmdbPosterUrl(HUNTER_X_HUNTER_NEUTRAL_POSTER_URL);
            } else if (activeTmdbPosterUrl) {
              setFailedTmdbPosterUrl(activeTmdbPosterUrl);
            } else if (resolvedDetailArtwork.heroUrl) {
              resolvedDetailArtwork.reportHeroError();
            } else {
              setBackgroundFailed(true);
            }
          }}
          onLogoError={() => {
            if (activeTmdbLogoUrl) {
              setFailedTmdbLogoUrl(activeTmdbLogoUrl);
            } else if (resolvedDetailArtwork.logoUrl) {
              resolvedDetailArtwork.reportLogoError();
            } else {
              setAioLogoFailed(true);
            }
          }}
          onBack={handleBack}
          onShare={handleShare}
          onPlay={() =>
            openPlayer(
              playerTargetAnimeId,
              playerTargetSeasonNum,
              finalDisplayedEpisodes[0]?.number ?? 1
            )
          }
        />
      </div>

      {/* Lower Content Stack fading into Solid Black */}
      <div className="relative z-10 mx-auto max-w-5xl px-4 pt-4 sm:px-8">
        {/* 2. EPISODE CAROUSEL (16:9 Anikura match) */}
        {showEpisodesSection && (
          <EpisodeCarousel
            anime={anime}
            sequelChain={sequelChain}
            availableSeasons={availableSeasons}
            currentSeason={currentSeason}
            activeSeasonNumber={activeSeasonNumber}
            episodes={finalDisplayedEpisodes}
            activeEpisodeNumber={
              finalDisplayedEpisodes.find(
                (ep) => !isEpisodeWatched(anime.id, activeSeasonNumber, ep.number)
              )?.number ?? finalDisplayedEpisodes[0]?.number
            }
            seasonMenuOpen={seasonMenuOpen}
            onToggleSeasonMenu={() => setSeasonMenuOpen((o) => !o)}
            onSelectSeason={handleSelectSeason}
            getSeasonDisplayTitle={getSeasonDisplayTitle}
            titleLanguage={settings.titleLanguage}
            fallbackPosterUrl={activeSeasonMedia.posterUrl}
            isEpisodeWatched={(episodeNumber) =>
              isEpisodeWatched(anime.id, activeSeasonNumber, episodeNumber)
            }
            onToggleEpisodeWatched={(episodeNumber) =>
              toggleEpisodeWatched(anime.id, activeSeasonNumber, episodeNumber)
            }
            onPlayEpisode={(episodeNumber) =>
              openPlayer(playerTargetAnimeId, playerTargetSeasonNum, episodeNumber)
            }
            isMovie={isMovie}
            loading={isSeasonSwitchingLoading}
          />
        )}

        {/* 3. TRAILERS CAROUSEL (16:9 Anikura match) */}
        <TrailersCarousel
          trailers={trailers}
          fallbackPosterUrl={activeSeasonMedia.posterUrl}
          loading={isSeasonSwitchingLoading}
          onCopyUrl={(url, title) => {
            void handleCopyTrailerUrl(url, title);
          }}
        />

        {/* 4. RELATED CAROUSEL */}
        {relatedCards.length > 0 && (
          <section aria-labelledby="heading-related" className="mt-8 text-left">
            <h2
              id="heading-related"
              className="mb-3.5 flex items-center gap-1 text-xl font-bold tracking-tight text-white"
            >
              <span>Related</span>
              <ChevronRight className="h-5 w-5 text-gray-400" aria-hidden="true" />
            </h2>
            <div className="scrollbar-hidden -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8">
              {relatedCards.map((rel) => (
                <motion.div
                  key={rel.id}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  className="w-[114px] shrink-0 sm:w-[152px]"
                >
                  <Link to={`/anime/${rel.id}`} className="block text-left">
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[14px] bg-[#1C1C1E]">
                      <ArtworkDisplay
                        imageUrl={rel.posterUrl}
                        alt={rel.title}
                        title={rel.posterUrl ? undefined : rel.title}
                        anime={rel}
                        artTheme={rel.artTheme || anime.artTheme}
                        variant="poster"
                      />
                    </div>
                    <p className="mt-1.5 truncate text-xs font-semibold tracking-tight text-white sm:text-sm">
                      <AnimeTitleText anime={rel} />
                    </p>
                    <p className="truncate text-[11px] text-white/55 sm:text-xs">
                      {rel.nativeTitle || rel.genre || 'Anime'}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>
        )}

        {/* 5. CAST & CREW CAROUSEL */}
        {activeSeasonMedia.cast.length > 0 && (
          <section aria-labelledby="heading-cast" className="mt-8 text-left">
            <Link
              to={`/anime/${activeSeasonMedia.effectiveAnimeId}/cast`}
              state={{
                cast: activeSeasonMedia.cast,
                title: displayTitle,
                animeId: activeSeasonMedia.effectiveAnimeId,
              }}
              className="group mb-3.5 inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              <h2
                id="heading-cast"
                className="text-xl font-bold tracking-tight text-white transition-colors group-hover:text-[#0A84FF]"
              >
                Cast &amp; Crew
              </h2>
              <ChevronRight
                className="h-5 w-5 stroke-[2.6] text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0A84FF]"
                aria-hidden="true"
              />
            </Link>

            <div className="scrollbar-hidden -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8">
              {activeSeasonMedia.cast.map((member) => (
                <Link
                  key={`${activeSeasonMedia.effectiveAnimeId}-${member.id}`}
                  to={buildPersonProfilePath(member)}
                  state={{
                    member,
                    fromAnimeId: activeSeasonMedia.effectiveAnimeId,
                    fromTitle: displayTitle,
                  }}
                  className="group flex w-24 shrink-0 flex-col items-center text-center focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[104px]"
                >
                  <div className="transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-[0.97]">
                    <PersonAvatar member={member} size="carousel" />
                  </div>
                  <p className="mt-2 line-clamp-2 w-full text-center text-[13px] leading-[1.2] font-bold text-white transition-colors group-hover:text-[#0A84FF] sm:text-[14px]">
                    {member.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 w-full text-center text-[12px] leading-[1.2] font-medium text-[#8E8E93] sm:text-[13px]">
                    {member.character}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 6. RATINGS & REVIEWS SECTION (Anikura match) */}
        <RatingsReviews
          animeId={activeSeasonAnime.id === anime.id && activeSeasonNumber !== 1
            ? `${anime.id}-season-${activeSeasonNumber}`
            : activeSeasonMedia.effectiveAnimeId}
          animeTitle={displayTitle}
          username={
            isAuthenticated
              ? currentUser?.name || userProfile.name || currentUser?.email?.split('@')[0]
              : undefined
          }
          isAuthenticated={isAuthenticated}
          onNotify={showToast}
        />

        {/* 7. ABOUT SECTION (Apple TV Synopsis + Common Sense + Tomatometer Cards) */}
        <section aria-labelledby="heading-about" className="mt-8 text-left">
          <h2
            id="heading-about"
            className="mb-3.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            About
          </h2>

          <div className="scrollbar-hide -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8">
            {/* Box 1: Synopsis Card */}
            <button
              type="button"
              onClick={() => setActiveAboutSheet('synopsis')}
              aria-label={`Read full synopsis for ${displayTitle}`}
              className={`flex min-h-[172px] w-[224px] shrink-0 flex-col justify-between rounded-2xl p-4 text-left transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[260px] ${
                fullPageAmbient
                  ? 'border border-white/10 bg-[#1C1C1E]/75 backdrop-blur-md hover:bg-[#242428]/85'
                  : 'bg-[#1C1C1E] hover:bg-[#242428]'
              }`}
            >
              <div>
                <h3 className="truncate text-[15px] font-bold tracking-tight text-white">
                  {displayTitle}
                </h3>
                <p className="mt-0.5 truncate text-[11px] font-bold tracking-wider text-white/50 uppercase">
                  {aboutGenres}
                </p>
              </div>
              <div className="relative mt-3">
                <p className="line-clamp-4 text-[13.5px] leading-[1.32] font-semibold text-white/90">
                  {activeDescription}
                </p>
                <div className="mt-1.5 flex justify-end">
                  <span className="text-[11px] font-bold tracking-wider text-white/55 uppercase">
                    MORE
                  </span>
                </div>
              </div>
            </button>

            {/* Box 2: Common Sense Age & Advisories Card */}
            <button
              type="button"
              onClick={() => setActiveAboutSheet('common-sense')}
              aria-label={`Open Common Sense age rating ${commonSenseData.ageLabel} details`}
              className={`flex min-h-[172px] w-[176px] shrink-0 flex-col justify-between rounded-2xl p-4 text-left transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[200px] ${
                fullPageAmbient
                  ? 'border border-white/10 bg-[#1C1C1E]/75 backdrop-blur-md hover:bg-[#242428]/85'
                  : 'bg-[#1C1C1E] hover:bg-[#242428]'
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <AgeCheckIcon className="h-[18px] w-[18px]" />
                  <span className="text-[19px] leading-none font-extrabold tracking-tight text-white tabular-nums">
                    {commonSenseData.ageLabel}
                  </span>
                </div>
                <p className="mt-1 truncate text-[11px] font-bold tracking-wider text-white/50 uppercase">
                  COMMON SENSE
                </p>
              </div>
              <div className="mt-3">
                <p className="line-clamp-4 text-[13.5px] leading-[1.28] font-bold text-white/90">
                  {commonSenseData.summary}
                </p>
                <div className="mt-1.5 flex justify-end">
                  <span className="text-[11px] font-bold tracking-wider text-white/55 uppercase">
                    MORE
                  </span>
                </div>
              </div>
            </button>

            {/* Box 3: Tomatometer Breakdown Card */}
            <button
              type="button"
              onClick={() => setActiveAboutSheet('tomatometer')}
              aria-label={`Open Tomatometer ${tomatometerData.scorePercent} review breakdown`}
              className={`flex min-h-[172px] w-[176px] shrink-0 flex-col justify-between rounded-2xl p-4 text-left transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[200px] ${
                fullPageAmbient
                  ? 'border border-white/10 bg-[#1C1C1E]/75 backdrop-blur-md hover:bg-[#242428]/85'
                  : 'bg-[#1C1C1E] hover:bg-[#242428]'
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <TomatoScoreIcon className="h-[18px] w-[18px]" />
                  <span className="text-[19px] leading-none font-extrabold tracking-tight text-white tabular-nums">
                    {tomatometerData.scorePercent}
                  </span>
                </div>
                <p className="mt-1 truncate text-[11px] font-bold tracking-wider text-white/50 uppercase">
                  TOMATOMETER
                </p>
              </div>

              <dl className="mt-3 space-y-0.5 text-[13px] font-bold">
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">Reviews</dt>
                  <dd className="text-white tabular-nums">{tomatometerData.reviews}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">Fresh</dt>
                  <dd className="text-white tabular-nums">{tomatometerData.fresh}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">Rotten</dt>
                  <dd className="text-white tabular-nums">{tomatometerData.rotten}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-white/75">Average</dt>
                  <dd className="text-white tabular-nums">{tomatometerData.average}</dd>
                </div>
              </dl>
            </button>
          </div>
        </section>

        {/* 7. INFORMATION SECTION */}
        <section aria-labelledby="heading-information" className="mt-10 text-left">
          <h2
            id="heading-information"
            className="mb-3 text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            Information
          </h2>

          <dl className="divide-y divide-white/10 border-b border-white/10">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Released
              </dt>
              <dd className="text-sm text-white/60">
                {isUpcomingEntry
                  ? anime.upcoming?.releaseDateLabel || 'Release date TBA'
                  : formatSeasonYear(activeSeasonMedia.season, activeReleaseYear)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Rated
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? anime.upcoming?.rating || 'Unknown' : activeSeasonMedia.rating}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Content Advisories
              </dt>
              <dd className="text-sm text-white/60">
                {isUpcomingEntry
                  ? 'Unknown'
                  : activeSeasonMedia.contentAdvisories?.join(', ') || deriveContentAdvisories(effectiveGenres)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Studio
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? anime.upcoming?.studios.join(', ') || 'Unknown' : activeSeasonMedia.studio}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Based on
              </dt>
              <dd className="text-sm text-white/60">
                {isUpcomingEntry ? anime.upcoming?.source || 'Unknown' : formatAniListSource(activeSeasonMedia.source)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Region of Origin
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? 'Unknown' : anime.regionOfOrigin}</dd>
            </div>
          </dl>
        </section>

        {/* 8. LANGUAGES SECTION */}
        <section aria-labelledby="heading-languages" className="mt-10 text-left">
          <h2
            id="heading-languages"
            className="mb-3 text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            Languages
          </h2>

          <dl className="divide-y divide-white/10 border-b border-white/10">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Original Audio
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? 'Unknown' : 'Japanese'}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Audio
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? 'Unknown' : 'Japanese, English'}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Subtitles
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? 'Unknown' : 'English'}</dd>
            </div>
          </dl>
        </section>

        {/* 9. DETAILS SECTION */}
        <section aria-labelledby="heading-details" className="mt-10 text-left">
          <h2
            id="heading-details"
            className="mb-3 text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            Details
          </h2>

          <dl className="divide-y divide-white/10 border-b border-white/10">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Format
              </dt>
              <dd className="text-sm text-white/60">
                {isUpcomingEntry
                  ? anime.upcoming?.format || 'Unknown'
                  : formatAniListFormat(activeSeasonMedia.rawFormat ??
                    (activeSeasonNumber === 1 ? anime.mediaFormat : undefined))}
              </dd>
            </div>
            {(!isUpcomingEntry || activeEpisodeCount != null) && (
              <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
                <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                  Episodes
                </dt>
                <dd className="text-sm tabular-nums text-white/60">
                  {isUpcomingEntry ? `${activeEpisodeCount} episodes` : activeEpisodeCount}
                </dd>
              </div>
            )}
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Episode Length
              </dt>
              <dd className="text-sm text-white/60">{isUpcomingEntry ? 'Unknown' : episodeLengthLabel}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Status
              </dt>
              <dd className="text-sm text-white/60">
                {isUpcomingEntry
                  ? `Coming soon${anime.upcoming?.broadcast ? ` · ${anime.upcoming.broadcast}` : ''}`
                  : formatAniListStatus(activeSeasonMedia.status)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Apple TV About Folder / Sheet Modal */}
      <AboutSheetModal
        activeSheet={activeAboutSheet}
        onClose={() => setActiveAboutSheet(null)}
        title={displayTitle}
        genresLabel={aboutGenres}
        description={activeDescription}
        ratingLabel={deriveRatingBoxLabel(activeSeasonMedia.rating)}
        commonSense={commonSenseData}
        tomatometer={tomatometerData}
        officialUrl={externalSiteLinks.officialUrl}
        twitterUrl={externalSiteLinks.twitterUrl}
        twitterHandle={externalSiteLinks.twitterHandle}
      />
    </div>
  );
}
