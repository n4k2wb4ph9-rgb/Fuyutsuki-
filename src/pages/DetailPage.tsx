import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Link2 } from 'lucide-react';
import {
  createFallbackAnimeEntry,
  type AnimeEntry,
  type CastMember,
  type EpisodeItem,
  type SeasonData,
} from '../types/anime';
import { AnimeCoverTrigger } from '../components/AnimeCoverTrigger';
import { fetchAnimeById } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import {
  normalizeMediaType,
  useResolvedArtwork,
  type ArtworkResolveRequest,
} from '../services/artworkResolver';
import {
  fetchAnikuraCatalog,
  mergeAnikuraMetadataIntoAnimeEntry,
  type AnikuraMetadata,
} from '../services/anikuraCatalog';
import {
  resolveCanonicalSeason,
  sanitizeCanonicalAnimeEntry,
} from '../services/canonicalSeasonResolver';
import { fetchTvdbSeriesEpisodes, loadAniListToTvdbMap } from '../api/tvdb';
import {
  fetchTmdbDetailArtwork,
  type TmdbArtworkSuccess,
} from '../api/tmdbArtwork';
import { fetchMalAnimeTrailers } from '../api/animeTrailers';
import { fetchUpcomingOnly } from '../api/tenrai';
import { mergeUniqueTrailers } from '../utils/trailers';
import { useAppState } from '../context/AppStateContext';
import { buildSeasonsFromAioVideos } from '../utils/aioMetaMapper';
import { getDefaultSeasonNumber } from '../utils/seasonNumber';
import {
  isUnreleasedStatus,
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
  stripHtmlTags,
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
  type AboutSheetKind,
} from '../components/AboutSheetModal';
import { InformationSheetModal } from '../components/InformationSheetModal';
import { TrackingEntryModal } from '../components/TrackingEntryModal';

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
    episodesCount: artwork?.episodeCount ?? season?.episodes.length ?? 0,
    trailersCount: artwork?.videos.length ?? season?.trailers?.length ?? 0,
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
    watchHistory,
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
  const [trackingModalOpen, setTrackingModalOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);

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
    const rawSeason = searchParams.get('season');
    const parsedSeason = rawSeason === null ? Number.NaN : Number(rawSeason);
    if (Number.isInteger(parsedSeason) && parsedSeason >= 0 && parsedSeason !== selectedSeasonNum) {
      setSelectedSeasonNum(parsedSeason);
    }
  }, [searchParams]);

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
    const baseIsUpcoming = Boolean(
      base.isUpcoming ||
      isUnreleasedStatus(base.status) ||
      id === '209827' ||
      id === 'mal-63794'
    );

    if (baseIsUpcoming) {
      setAioMetaResolved(true);
    } else {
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
          if (current.isUpcoming || isUnreleasedStatus(current.status)) return;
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
            if (Number.isInteger(requestedSeason) && requestedSeason >= 0) {
              setSelectedSeasonNum(requestedSeason);
            } else {
              setSelectedSeasonNum(getDefaultSeasonNumber(mappedSeasons));
            }
          }
          const aioEnriched: AnimeEntry = {
            ...current,
            title: current.anikuraTitle || anikuraMetaRef.current?.title || meta.name || current.title,
            synopsis: stripHtmlTags(current.anikuraSynopsis || anikuraMetaRef.current?.synopsis || meta.description || current.synopsis),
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
    }

    if (!baseIsUpcoming) {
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
    }

    if (!hasNumericAniListId) {
      const routeMalId = base.malId || Number(id.replace(/^mal-/, ''));
      resolveCanonicalSeason({
        id,
        malId: Number.isInteger(routeMalId) && routeMalId > 0 ? routeMalId : undefined,
        anilistId: base.anilistId,
        baseAnime: base,
        seasonNumber: Number.isInteger(urlSeason) && urlSeason >= 0 ? urlSeason : undefined,
        signal: controller.signal,
        enrichUnreleasedWithTenrai: true,
      })
        .then((resolution) => {
          if (!mounted || !resolution) return;
          registerEntries(resolution.chain);
          if (resolution.shouldRedirectToRoot && resolution.rootId !== id) {
            navigate(`/anime/${resolution.rootId}?season=${resolution.targetSeasonNumber}`, {
              replace: true,
              state: { anime: resolution.rootAnime },
            });
            return;
          }
          const cleanRoot = sanitizeCanonicalAnimeEntry(resolution.rootAnime);
          animeRef.current = cleanRoot;
          setAnime(cleanRoot);
          setSequelChain(resolution.chain);
          setSelectedSeasonNum(resolution.targetSeasonNumber);
        })
        .catch(() => {
          // Keep the route-state or cached entry available when Tenrai/AniList are offline.
        });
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
        const isDetailedUnreleased = Boolean(
          base.isUpcoming ||
          live.isUpcoming ||
          detailed.isUpcoming ||
          isUnreleasedStatus(detailed.status) ||
          detailed.anilistId === 209827
        );
        const anikuraPoster = isDetailedUnreleased
          ? undefined
          : (anikuraMeta?.poster || live.anikuraPoster || detailed.anikuraPoster || base.anikuraPoster);
        const anikuraBanner = isDetailedUnreleased
          ? undefined
          : (anikuraMeta?.banner || live.anikuraBanner || detailed.anikuraBanner || base.anikuraBanner);
        const enrichedBase = sanitizeCanonicalAnimeEntry({
          ...detailed,
          malId: detailed.malId || base.malId || live.malId,
          anilistId: detailed.anilistId || base.anilistId || numericId,
          kitsuId: detailed.kitsuId || base.kitsuId || live.kitsuId,
          tmdbId: isDetailedUnreleased ? undefined : (detailed.tmdbId || base.tmdbId || live.tmdbId),
          isUpcoming: isDetailedUnreleased || undefined,
          upcoming: base.upcoming || live.upcoming || detailed.upcoming,
          anikuraId: isDetailedUnreleased ? undefined : (anikuraMeta?.anikuraId || detailed.anikuraId || base.anikuraId || live.anikuraId),
          anikuraPoster,
          anikuraBanner,
          anikuraEpisodes: isDetailedUnreleased ? undefined : (detailed.anikuraEpisodes || base.anikuraEpisodes || live.anikuraEpisodes),
          anikuraTitle: isDetailedUnreleased ? undefined : (anikuraMeta?.title || detailed.anikuraTitle || base.anikuraTitle),
          anikuraSynopsis: isDetailedUnreleased ? undefined : (anikuraMeta?.synopsis || detailed.anikuraSynopsis || base.anikuraSynopsis),
          posterUrl: anikuraPoster || detailed.anilistPoster || detailed.posterUrl,
          bannerImage: isDetailedUnreleased
            ? (detailed.bannerImage || undefined)
            : (anikuraBanner || detailed.bannerImage || undefined),
          heroUrl: isDetailedUnreleased
            ? (
                detailed.bannerImage ||
                detailed.anilistPoster ||
                detailed.posterUrl ||
                undefined
              )
            : (anikuraBanner || detailed.bannerImage || detailed.heroUrl || detailed.anilistPoster || detailed.posterUrl || undefined),
          synopsis: stripHtmlTags(detailed.synopsis),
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
                  anilistId: detailed.anilistId || numericId,
                  malId: detailed.malId || base.malId,
                  status: detailed.status,
                  title: detailed.title,
                  synopsis: stripHtmlTags(detailed.synopsis),
                  posterUrl: anikuraPoster || detailed.anilistPoster || detailed.posterUrl,
                  heroImageUrl: isDetailedUnreleased
                    ? (
                        detailed.bannerImage ||
                        detailed.anilistPoster ||
                        detailed.posterUrl ||
                        undefined
                      )
                    : (anikuraBanner || detailed.bannerImage || detailed.heroImageUrl || detailed.anilistPoster || detailed.posterUrl || undefined),
                },
                ...(base.seasons ?? []).slice(1),
              ]
            : detailed.seasons,
          relatedIds:
            (detailed.relatedIds ?? []).length > 0
              ? detailed.relatedIds
              : fallbackRelatedIds,
        });
        const enriched = isDetailedUnreleased
          ? enrichedBase
          : mergeAnikuraMetadataIntoAnimeEntry(
              enrichedBase,
              anikuraMetaRef.current,
              aioMetaRef.current
            );
        animeRef.current = enriched;
        setAnime(enriched);
        registerEntries([enriched]);

        const resolution = await resolveCanonicalSeason({
          id,
          anilistId: enriched.anilistId || numericId,
          malId: enriched.malId,
          baseAnime: enriched,
          seasonNumber: Number.isInteger(urlSeason) && urlSeason >= 0 ? urlSeason : undefined,
          signal: controller.signal,
          enrichUnreleasedWithTenrai: true,
        }).catch(() => null);

        if (!mounted || controller.signal.aborted) return;

        if (resolution?.shouldRedirectToRoot && resolution.rootId !== id) {
          registerEntries(resolution.chain);
          navigate(`/anime/${resolution.rootId}?season=${resolution.targetSeasonNumber}`, {
            replace: true,
            state: { anime: resolution.rootAnime },
          });
          return;
        }

        const resolvedChain = resolution?.chain ?? [];
        if (resolvedChain.length > 0) {
          setSequelChain(resolvedChain);
          registerEntries(resolvedChain);
          if (resolution && Number.isInteger(urlSeason) && urlSeason >= 0) {
            if (resolution.seasons.some((s) => s.seasonNumber === urlSeason)) {
              setSelectedSeasonNum(urlSeason);
            }
          }

          for (const sequelEntry of resolvedChain.slice(1)) {
            const sequelIsUnreleased = Boolean(
              sequelEntry.isUpcoming ||
              isUnreleasedStatus(sequelEntry.status) ||
              sequelEntry.anilistId === 209827 ||
              sequelEntry.malId === 63794
            );
            if (!sequelIsUnreleased) {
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
                  const seasonWithMetadata = sanitizeCanonicalAnimeEntry(
                    mergeAnikuraMetadataIntoAnimeEntry(sequelEntry, metadata, null)
                  );
                  setSequelChain((prev) => prev.map((item) => item.id === sequelEntry.id ? seasonWithMetadata : item));
                  registerEntries([seasonWithMetadata]);
                })
                .catch(() => {
                  // AniList sequel details remain the season-specific fallback.
                });
            }
          }
        }

        if (detailed.mediaFormat !== 'MOVIE' && !isDetailedUnreleased) {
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
    if (
      isUnreleasedStatus(currentSeason?.status) ||
      currentSeason?.anilistId === 209827 ||
      currentSeason?.malId === 63794
    ) {
      return;
    }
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
  const isUpcomingSeason = Boolean(
    isUnreleasedStatus(currentSeason?.status) ||
    isUnreleasedStatus(activeSeasonAnime.status) ||
    activeSeasonAnime.isUpcoming ||
    (activeSeasonAnime.id === anime.id && activeSeasonNumber === 1 && (anime.isUpcoming || isUnreleasedStatus(anime.status)))
  );
  const isUpcomingEntry = isUpcomingSeason;
  const isMovie = anime.mediaFormat === 'MOVIE';
  const isNonBaseSeason = activeSeasonNumber !== 1 || Boolean(currentSeason?.isSpecials);
  const activeThumbsKey = `${activeSeasonAnime.id}:${isMovie ? 'movie' : activeSeasonNumber}`;
  const isTmdbArtworkForCurrent = tmdbArtworkState.key === activeThumbsKey;
  const activeTmdbArtwork =
    !isUpcomingSeason && isTmdbArtworkForCurrent && tmdbArtworkState.data?.ok
      ? tmdbArtworkState.data
      : null;
  const isSeasonSwitchingLoading =
    !isUpcomingSeason && isTmdbArtworkForCurrent && tmdbArtworkState.loading && isNonBaseSeason;
  const activeSeasonTitle = currentSeason?.title || activeTmdbArtwork?.seasonName || activeSeasonMedia.title;
  const activeNativeTitle = activeTmdbArtwork?.nativeTitle || currentSeason?.nativeTitle ||
    (activeSeasonAnime.id !== anime.id || activeSeasonNumber === 1 ? activeSeasonAnime.nativeTitle : undefined);
  const activeDescription = stripHtmlTags(
    isUpcomingSeason
      ? currentSeason?.synopsis || activeSeasonAnime.synopsis || activeSeasonMedia.description || ''
      : activeTmdbArtwork?.overview || activeSeasonMedia.description
  );
  const activeReleaseYear = isUpcomingSeason
    ? activeSeasonAnime.upcoming?.releaseDateLabel ||
      currentSeason?.releaseYear ||
      activeSeasonAnime.releaseYear ||
      'Release date TBA'
    : activeTmdbArtwork?.airDate?.slice(0, 4) || activeSeasonMedia.releaseYear;
  const activeEpisodeDuration = activeTmdbArtwork?.runtime || currentSeason?.runtimeMinutes ||
    activeSeasonMedia.episodeDurationMinutes;
  const rawDuration = isUpcomingSeason
    ? (activeEpisodeDuration > 0 ? activeEpisodeDuration : '')
    : (activeEpisodeDuration || currentSeason?.episodes[0]?.duration || '');
  const runtimeLabel = rawDuration
    ? formatRuntimeLabel(rawDuration)
    : (isUpcomingSeason ? '' : 'Runtime unavailable');
  const episodeLengthLabel = rawDuration
    ? formatAppleInformationRuntime(rawDuration)
    : 'Unavailable';
  const activeExternalRatings = {
    ...(activeSeasonMedia.externalRatings || {}),
    ...(activeTmdbArtwork?.voteAverage != null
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
    if (isUpcomingSeason) return [];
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
    if (displayedEpisodes.length > 0) return displayedEpisodes;
    return Array.from({ length: 12 }, (_, idx) => {
      const epNum = idx + 1;
      return {
        number: epNum,
        title: `Episode ${epNum}`,
        duration: '24m',
        description: activeSeasonMedia.description || '',
        imageUrl:
          activeSeasonMedia.heroImageUrl ||
          activeSeasonMedia.posterUrl,
        artTheme: anime.artTheme,
      };
    });
  })();

  const activeEpisodeCount = isUpcomingSeason
    ? (
        (activeSeasonAnime.upcoming?.episodes && activeSeasonAnime.upcoming.episodes > 0
          ? activeSeasonAnime.upcoming.episodes
          : undefined) ??
        (currentSeason?.episodeCount && currentSeason.episodeCount > 0
          ? currentSeason.episodeCount
          : undefined) ??
        (activeSeasonAnime.totalEpisodes && activeSeasonAnime.totalEpisodes > 0
          ? activeSeasonAnime.totalEpisodes
          : undefined)
      )
    : activeTmdbArtwork?.episodeCount ?? activeSeasonMedia.totalEpisodes ?? finalDisplayedEpisodes.length;
  const showEpisodesSection =
    (!isUpcomingSeason && (isSeasonSwitchingLoading || finalDisplayedEpisodes.length > 0)) ||
    availableSeasons.length > 1;

  const activeMalTrailersKey = `${activeSeasonAnime.id}:${isMovie ? 'movie' : activeSeasonNumber}`;
  const activeMalTrailers =
    malTrailersState.key === activeMalTrailersKey ? malTrailersState.trailers : [];
  const tmdbTrailers = activeTmdbArtwork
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
  const trailers = mergeUniqueTrailers(
    tmdbTrailers,
    activeMalTrailers,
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

  const effectiveGenres = activeSeasonMedia.genres;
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
    setFailedTmdbPosterUrl(null);
    setFailedTmdbLogoUrl(null);

    const targetId = season.id || season.animeId || anime.id;
    const seasonIsUnreleased = Boolean(
      isUnreleasedStatus(season.status) ||
      season.anilistId === 209827 ||
      season.malId === 63794
    );
    seasonFetchAbortRef.current?.abort();
    const controller = new AbortController();
    seasonFetchAbortRef.current = controller;

    if (!seasonIsUnreleased) {
      // Trigger a fresh /api/meta/{new_season_id} call on released season switches only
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
    }

    // Fetch canonical AniList season entry (and Tenrai fallback ONLY for unreleased entries)
    const numericTargetId = season.anilistId || Number(targetId);
    const targetMalId = season.malId;
    const upsertSeasonEntry = (rawSeasonEntry: AnimeEntry) => {
      const seasonEntry = sanitizeCanonicalAnimeEntry(rawSeasonEntry);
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
          const idx = baseList.findIndex(
            (item) => item.id === seasonEntry.id || item.anilistId === seasonEntry.anilistId
          );
          if (idx >= 0) {
            const next = [...baseList];
            next[idx] = seasonEntry;
            return next;
          }
          return [...baseList, seasonEntry];
        });
      }
    };

    if (Number.isInteger(numericTargetId) && numericTargetId > 0) {
      fetchAnimeById(numericTargetId, controller.signal)
        .then(async (seasonDetail) => {
          if (controller.signal.aborted) return;
          let seasonEntry: AnimeEntry = sanitizeCanonicalAnimeEntry({
            ...seasonDetail,
            synopsis: stripHtmlTags(seasonDetail.synopsis),
            isUpcoming: seasonIsUnreleased || seasonDetail.isUpcoming || isUnreleasedStatus(seasonDetail.status),
          });
          if (seasonIsUnreleased) {
            if ((!seasonEntry.synopsis || seasonEntry.synopsis === seasonEntry.title || !seasonEntry.upcoming) && (targetMalId || numericTargetId)) {
              const tenraiFallback = await fetchUpcomingOnly({
                malId: targetMalId,
                anilistId: numericTargetId,
                status: seasonEntry.status || season.status,
                signal: controller.signal,
                existing: seasonEntry,
              });
              if (tenraiFallback && !controller.signal.aborted) {
                seasonEntry = sanitizeCanonicalAnimeEntry({
                  ...seasonEntry,
                  synopsis: stripHtmlTags(seasonEntry.synopsis || tenraiFallback.synopsis),
                  upcoming: tenraiFallback.upcoming || seasonEntry.upcoming,
                  bannerImage: seasonEntry.bannerImage || tenraiFallback.bannerImage,
                  anilistPoster: seasonEntry.anilistPoster || tenraiFallback.anilistPoster,
                  posterUrl: seasonEntry.posterUrl || tenraiFallback.posterUrl,
                  heroUrl:
                    seasonEntry.bannerImage ||
                    seasonEntry.anilistPoster ||
                    seasonEntry.posterUrl ||
                    tenraiFallback.heroUrl,
                });
              }
            }
          } else {
            try {
              const metadata = await fetchAnikuraCatalog({
                anilistId: numericTargetId,
                kitsuId: targetId === anime.id ? anime.kitsuId : undefined,
                malId: targetMalId || (targetId === anime.id ? anime.malId : undefined),
                tmdbId: targetId === anime.id ? anime.tmdbId : undefined,
                anikuraId: targetId === anime.id ? anime.anikuraId : undefined,
                title: season.title || seasonDetail.title,
              }, { signal: controller.signal });
              if (metadata && !controller.signal.aborted) {
                seasonEntry = mergeAnikuraMetadataIntoAnimeEntry(seasonDetail, metadata, null);
              }
            } catch {
              // AniList detail remains a complete season-specific fallback.
            }
          }
          if (controller.signal.aborted) return;
          upsertSeasonEntry(seasonEntry);
        })
        .catch(async () => {
          if (controller.signal.aborted || !seasonIsUnreleased || (!targetMalId && !numericTargetId)) return;
          const tenraiFallback = await fetchUpcomingOnly({
            malId: targetMalId,
            anilistId: numericTargetId,
            status: season.status,
            signal: controller.signal,
          });
          if (tenraiFallback && !controller.signal.aborted) {
            upsertSeasonEntry({
              ...tenraiFallback,
              id: String(numericTargetId),
              anilistId: numericTargetId,
              malId: targetMalId,
              synopsis: stripHtmlTags(tenraiFallback.synopsis),
              isUpcoming: true,
            });
          }
        });
    } else if (seasonIsUnreleased && targetMalId) {
      fetchUpcomingOnly({
        malId: targetMalId,
        status: season.status,
        signal: controller.signal,
      })
        .then((tenraiEntry) => {
          if (tenraiEntry && !controller.signal.aborted) {
            upsertSeasonEntry({
              ...tenraiEntry,
              synopsis: stripHtmlTags(tenraiEntry.synopsis),
              isUpcoming: true,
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
    if (!anime?.id || anime.title === 'Unknown Anime' || isUpcomingSeason) return null;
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
    isUpcomingSeason,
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

  const unreleasedHeroFallback = !backgroundFailed
    ? (
        activeSeasonAnime.anikuraBanner ||
        activeSeasonAnime.bannerImage ||
        currentSeason?.heroImageUrl ||
        activeSeasonMedia.heroImageUrl ||
        activeSeasonAnime.anilistPoster ||
        activeSeasonAnime.posterUrl ||
        currentSeason?.posterUrl ||
        activeSeasonMedia.posterUrl ||
        (activeIsBase ? anime.anikuraBanner || anime.bannerImage || anime.anilistPoster || anime.posterUrl : undefined) ||
        undefined
      )
    : undefined;
  const seasonFallbackHero =
    !backgroundFailed
      ? activeSeasonMedia.heroImageUrl || activeSeasonMedia.posterUrl || undefined
      : undefined;
  const activeTmdbPosterUrl =
    !isUpcomingSeason && activeTmdbArtwork?.posterUrl && activeTmdbArtwork.posterUrl !== failedTmdbPosterUrl
      ? activeTmdbArtwork.posterUrl
      : undefined;
  const activeTmdbLogoUrl =
    !isUpcomingSeason && activeTmdbArtwork?.logoUrl && activeTmdbArtwork.logoUrl !== failedTmdbLogoUrl
      ? activeTmdbArtwork.logoUrl
      : undefined;
  const detailHeroUrl = isUpcomingSeason
    ? unreleasedHeroFallback
    : (resolvedDetailArtwork.isLoading || isSeasonSwitchingLoading) && isNonBaseSeason
      ? undefined
      : activeTmdbPosterUrl || resolvedDetailArtwork.heroUrl || seasonFallbackHero;
  const detailTitleLogoUrl = isUpcomingSeason
    ? activeSeasonMedia.logoUrl
    : (resolvedDetailArtwork.isLoading || isSeasonSwitchingLoading) && isNonBaseSeason
      ? ''
      : activeTmdbLogoUrl || resolvedDetailArtwork.logoUrl || activeSeasonMedia.logoUrl;
  const inLibrary = isInLibrary(anime.id);
  const playerTargetAnimeId = activeSeasonMedia.effectiveAnimeId;
  const playerTargetSeasonNum =
    playerTargetAnimeId !== anime.id ? 1 : activeSeasonNumber;
  const matchingHistory = watchHistory.find(
    (entry) =>
      entry.animeId === playerTargetAnimeId ||
      entry.animeId === anime.id
  );
  const continueWatchingData =
    matchingHistory &&
    matchingHistory.progress > 0 &&
    matchingHistory.progress < 98
      ? (() => {
          const totalSec =
            matchingHistory.duration && matchingHistory.duration > 0
              ? matchingHistory.duration
              : (activeEpisodeDuration || 24) * 60;
          const curSec =
            matchingHistory.currentTime && matchingHistory.currentTime > 0
              ? matchingHistory.currentTime
              : Math.round((matchingHistory.progress / 100) * totalSec);
          const remainingMin = Math.max(
            1,
            Math.ceil((totalSec - curSec) / 60)
          );
          return {
            progressPercent: matchingHistory.progress,
            remainingLabel: `${remainingMin}m`,
            episodeNumber:
              matchingHistory.episodeNumber ||
              matchingHistory.episode ||
              1,
            resumeSeconds: Math.floor(curSec),
          };
        })()
      : null;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-black pb-16 text-white">
      {/* Feature 2: Sticky Boxy Header on Scroll */}
      <DetailStickyHeader
        visible={stickyHeaderVisible}
        title={displayTitle}
        logoUrl={detailTitleLogoUrl}
        inList={inLibrary}
        onBack={handleBack}
        onToggleList={() => setTrackingModalOpen(true)}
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
          resolvedGenres={activeSeasonMedia.genres}
          resolvedStatus={isUpcomingEntry ? 'Coming soon' : activeSeasonMedia.status ?? ''}
          resolvedRating={isUpcomingEntry ? activeSeasonAnime.upcoming?.rating || activeSeasonMedia.rating || 'Unknown' : activeSeasonMedia.rating ?? ''}
          isUnreleased={isUpcomingEntry}
          resolvedAverageScore={activeSeasonMedia.averageScore}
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
          firstEpisodeNumber={finalDisplayedEpisodes[0]?.number ?? 1}
          hideTopNav={stickyHeaderVisible}
          onBackgroundError={() => {
            if (activeTmdbPosterUrl) {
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
          onOpenTracking={() => setTrackingModalOpen(true)}
          onOpenInfo={() => setInfoModalOpen(true)}
          continueWatching={continueWatchingData}
          onResume={(epNum, resumeSeconds) =>
            openPlayer(
              playerTargetAnimeId,
              playerTargetSeasonNum,
              epNum,
              resumeSeconds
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
            episodes={isUpcomingSeason ? [] : finalDisplayedEpisodes}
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

        {/* 3. TRAILERS CAROUSEL */}
        <TrailersCarousel
          trailers={trailers}
          fallbackPosterUrl={activeSeasonMedia.posterUrl}
          loading={isSeasonSwitchingLoading}
          trailersPageTo={`/anime/${activeSeasonMedia.effectiveAnimeId}/trailers`}
          trailersRouteState={{
            trailers,
            title: displayTitle,
            fallbackPosterUrl: activeSeasonMedia.posterUrl,
            animeId: activeSeasonMedia.effectiveAnimeId,
            seasonNumber: activeSeasonNumber,
            mediaFormat: anime.mediaFormat,
            malId: activeSeasonAnime.malId ?? anime.malId,
            tmdbId: activeSeasonAnime.tmdbId ?? anime.tmdbId,
          }}
          onCopyUrl={(url, title) => {
            void handleCopyTrailerUrl(url, title);
          }}
        />

        {/* 4. RELATED CAROUSEL */}
        {relatedCards.length > 0 && (
          <section aria-labelledby="heading-related" className="mt-8 text-left">
            <Link
              to={`/anime/${activeSeasonMedia.effectiveAnimeId}/related`}
              state={{
                related: relatedCards,
                title: displayTitle,
                animeId: activeSeasonMedia.effectiveAnimeId,
              }}
              className="group mb-3.5 inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-white"
            >
              <h2
                id="heading-related"
                className="text-xl font-bold tracking-tight text-white group-hover:underline"
              >
                Related
              </h2>
              <ChevronRight
                className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
                aria-hidden="true"
              />
            </Link>
            <div className="scrollbar-hidden -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8">
              {relatedCards.map((rel) => {
                const relAnime = {
                  ...createFallbackAnimeEntry(rel.id),
                  ...getAnimeById(rel.id),
                  id: rel.id,
                  title: rel.title,
                  englishTitle: 'englishTitle' in rel ? rel.englishTitle : undefined,
                  romajiTitle: 'romajiTitle' in rel ? rel.romajiTitle : undefined,
                  nativeTitle: rel.nativeTitle,
                  posterUrl: rel.posterUrl,
                  artTheme: rel.artTheme || anime.artTheme,
                  genre: rel.genre || 'Anime',
                };
                return (
                <motion.div
                  key={rel.id}
                  whileTap={{ scale: 0.97 }}
                  className="w-[114px] shrink-0 sm:w-[152px]"
                >
                  <AnimeCoverTrigger
                    anime={relAnime}
                    onActivate={() => navigate(`/anime/${rel.id}`)}
                    ariaLabel={rel.title}
                    className="block text-left"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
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
                    <p className="truncate text-[11px] text-gray-400 sm:text-xs">
                      {rel.nativeTitle || rel.genre || 'Anime'}
                    </p>
                  </AnimeCoverTrigger>
                </motion.div>
                );
              })}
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
              className="group mb-3.5 inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-white"
            >
              <h2
                id="heading-cast"
                className="text-xl font-bold tracking-tight text-white group-hover:underline"
              >
                Cast &amp; crew
              </h2>
              <ChevronRight
                className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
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
                  className="group flex w-24 shrink-0 flex-col items-center text-center focus-visible:outline-2 focus-visible:outline-white sm:w-[104px]"
                >
                  <div className="transition-transform duration-150 group-active:scale-[0.97]">
                    <PersonAvatar member={member} size="carousel" />
                  </div>
                  <p className="mt-2 line-clamp-2 w-full text-center text-[13px] leading-[1.2] font-bold text-white group-hover:underline sm:text-[14px]">
                    {member.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 w-full text-center text-[12px] leading-[1.2] font-medium text-gray-400 sm:text-[13px]">
                    {member.character || 'Character'}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 6. RATINGS & REVIEWS SECTION */}
        <RatingsReviews
          animeId={activeSeasonAnime.id === anime.id && activeSeasonNumber !== 1
            ? `${anime.id}-season-${activeSeasonNumber}`
            : activeSeasonMedia.effectiveAnimeId}
          routeAnimeId={activeSeasonMedia.effectiveAnimeId}
          animeTitle={displayTitle}
          username={
            isAuthenticated
              ? currentUser?.name || userProfile.name || currentUser?.email?.split('@')[0]
              : undefined
          }
          isAuthenticated={isAuthenticated}
          onNotify={showToast}
        />

        {/* 7. ABOUT CARD + 2-COLUMN METADATA GRID */}
        <section aria-labelledby="heading-about" className="mt-8 text-left">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              id="heading-about"
              className="text-xl font-bold tracking-tight text-white"
            >
              About
            </h2>
            <button
              type="button"
              onClick={() => setInfoModalOpen(true)}
              className="rounded-lg border border-white/12 bg-[#111111] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-black"
            >
              Information
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0A0A0A] p-4">
            <h3 className="text-base font-bold tracking-tight text-white">
              {displayTitle}
            </h3>

            {activeDescription && (
              <div className="mt-2">
                <p
                  className={`text-sm leading-relaxed text-white/80 ${
                    aboutExpanded ? '' : 'line-clamp-4'
                  }`}
                >
                  {activeDescription}
                </p>
                {activeDescription.length > 180 && (
                  <button
                    type="button"
                    onClick={() => setAboutExpanded((v) => !v)}
                    className="mt-1.5 text-xs font-bold text-white hover:underline"
                  >
                    {aboutExpanded ? 'Less' : 'More'}
                  </button>
                )}
              </div>
            )}

            {effectiveGenres.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {effectiveGenres.map((genre) => (
                  <span
                    key={genre}
                    className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            {(externalSiteLinks.officialUrl || externalSiteLinks.twitterUrl) && (
              <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-white/10 pt-3.5">
                {externalSiteLinks.officialUrl && (
                  <a
                    href={externalSiteLinks.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:underline"
                  >
                    <Link2 className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                    <span>Official Site</span>
                  </a>
                )}
                {externalSiteLinks.twitterUrl && externalSiteLinks.twitterHandle && (
                  <a
                    href={externalSiteLinks.twitterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:underline"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 fill-current text-gray-400"
                    >
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                    <span>X {externalSiteLinks.twitterHandle}</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* 2-Column Metadata Grid */}
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-white/10 bg-[#0A0A0A] p-4">
            <div>
              <dt className="text-xs text-gray-400">Released</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white uppercase">
                {isUpcomingEntry
                  ? activeReleaseYear
                  : activeSeasonMedia.season || formatSeasonYear(activeSeasonMedia.season, activeReleaseYear)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Status</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {isUpcomingEntry ? 'Coming soon' : formatAniListStatus(activeSeasonMedia.status)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Format</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {isUpcomingEntry
                  ? activeSeasonAnime.upcoming?.format || formatAniListFormat(activeSeasonMedia.rawFormat) || 'Unknown'
                  : formatAniListFormat(
                      activeSeasonMedia.rawFormat ??
                        (activeSeasonNumber === 1 ? anime.mediaFormat : undefined)
                    )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Rated</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {isUpcomingEntry
                  ? activeSeasonAnime.upcoming?.rating || activeSeasonMedia.rating || 'Unknown'
                  : activeSeasonMedia.rating || deriveRatingBoxLabel(activeSeasonMedia.rating)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Studio</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {isUpcomingEntry
                  ? activeSeasonAnime.upcoming?.studios.join(', ') || activeSeasonMedia.studio || 'Unknown'
                  : activeSeasonMedia.studio || 'Unknown'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Based on</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {isUpcomingEntry
                  ? activeSeasonAnime.upcoming?.source || formatAniListSource(activeSeasonMedia.source) || 'Unknown'
                  : formatAniListSource(activeSeasonMedia.source)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Audio</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                Japanese, English
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">Subtitles</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                English
              </dd>
            </div>
            <div className="col-span-2 border-t border-white/10 pt-3">
              <dt className="text-xs text-gray-400">Content advisory</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {activeSeasonMedia.contentAdvisories?.join(', ') ||
                  deriveContentAdvisories(effectiveGenres)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Legacy About Sheet Modal (kept for Common Sense / Tomatometer compatibility) */}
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

      {/* Dedicated Boxy Information Sheet Modal */}
      <InformationSheetModal
        open={infoModalOpen}
        onClose={() => setInfoModalOpen(false)}
        title={displayTitle}
        synopsis={activeDescription}
        releaseYear={activeReleaseYear}
        ageRating={deriveRatingBoxLabel(activeSeasonMedia.rating)}
        studio={isUpcomingEntry ? activeSeasonAnime.upcoming?.studios.join(', ') || activeSeasonMedia.studio || 'Unknown' : activeSeasonMedia.studio}
        basedOn={isUpcomingEntry ? activeSeasonAnime.upcoming?.source || formatAniListSource(activeSeasonMedia.source) || 'Unknown' : formatAniListSource(activeSeasonMedia.source)}
        status={isUpcomingEntry ? 'Coming soon' : formatAniListStatus(activeSeasonMedia.status)}
        episodesCount={activeEpisodeCount}
      />

      {/* Add/Edit Tracking Modal (List Entry & More Details) */}
      <TrackingEntryModal
        open={trackingModalOpen}
        onClose={() => setTrackingModalOpen(false)}
        anime={activeSeasonAnime}
        displayTitle={displayTitle}
        posterUrl={activeSeasonMedia.posterUrl}
        bannerUrl={detailHeroUrl || activeSeasonMedia.heroImageUrl}
        totalEpisodes={activeEpisodeCount}
        currentSeasonNumber={activeSeasonNumber}
      />
    </div>
  );
}
