import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronRight,
  Play,
  Check,
  MoreHorizontal,
  CheckCircle2,
} from 'lucide-react';
import {
  type AnimeEntry,
  type CastMember,
  type EpisodeItem,
} from '../types/anime';
import { fetchAnimeById, fetchSequelChain } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import {
  normalizeMediaType,
  resolveCardThumbnailUrl,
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
import { PersonAvatar } from '../components/PersonAvatar';
import { buildPersonProfilePath } from '../utils/castFilmography';
import {
  AboutSheetModal,
  AgeCheckIcon,
  TomatoScoreIcon,
  type AboutSheetKind,
} from '../components/AboutSheetModal';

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
  const [openEpisodeMenu, setOpenEpisodeMenu] = useState<number | null>(null);
  const [openTrailerMenu, setOpenTrailerMenu] = useState<string | null>(null);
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
      setOpenEpisodeMenu(null);
      setOpenTrailerMenu(null);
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
    setOpenEpisodeMenu(null);
    setOpenTrailerMenu(null);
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
          synopsis: current.anikuraSynopsis || anikuraMetaRef.current?.synopsis || meta.description || current.synopsis,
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
        const enriched = mergeAnikuraMetadataIntoAnimeEntry(
          enrichedBase,
          anikuraMetaRef.current,
          aioMetaRef.current
        );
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
  const displayTitle = getAnimeDisplayTitle(
    {
      ...activeSeasonAnime,
      title: activeSeasonMedia.title,
      ...(currentSeason?.isSpecials ? {
        englishTitle: activeSeasonMedia.title,
        romajiTitle: activeSeasonMedia.title,
        nativeTitle: activeSeasonMedia.title,
      } : {}),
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

  const displayedEpisodes: EpisodeItem[] =
    hasAioSeasonVideos || anime.mediaFormat === 'MOVIE'
      ? baseEpisodes
      : baseEpisodes.length >= 12
        ? baseEpisodes
        : Array.from({ length: 12 }, (_, idx) => {
            if (baseEpisodes[idx]) return baseEpisodes[idx];
            const template = baseEpisodes[0];
            return {
              number: idx + 1,
              title: `Episode ${idx + 1}`,
              duration: template?.duration || '24m',
              description: template?.description || activeSeasonMedia.description || '',
              imageUrl:
                template?.imageUrl ||
                activeSeasonMedia.heroImageUrl ||
                activeSeasonMedia.posterUrl,
              artTheme: anime.artTheme,
            };
          });

  const showEpisodesSection =
    anime.mediaFormat !== 'MOVIE' && displayedEpisodes.length > 0;

  const rawDuration =
    activeSeasonMedia.episodeDurationMinutes ||
    currentSeason?.episodes[0]?.duration ||
    '24m';
  const runtimeLabel = formatRuntimeLabel(rawDuration);
  const episodeLengthLabel = formatAppleInformationRuntime(rawDuration);

  const trailers = (activeSeasonMedia.trailers ?? []).filter((t) => Boolean(t.url));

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
  const activeDescription = activeSeasonMedia.description;
  const externalSiteLinks = extractExternalSiteLinks(activeSeasonMedia.externalLinks);

  const commonSenseData = deriveCommonSenseCardData({
    rating: activeSeasonMedia.rating,
    genres: effectiveGenres,
    contentAdvisories: activeSeasonMedia.contentAdvisories,
  });
  const tomatometerData = deriveTomatometerCardData({
    averageScore: activeSeasonMedia.averageScore,
    id: activeSeasonMedia.effectiveAnimeId,
  });

  const handleSelectSeason = (season: (typeof availableSeasons)[number]) => {
    setSelectedSeasonNum(season.seasonNumber);
    const nextParams = new URLSearchParams(searchParams);
    if (season.seasonNumber === 1) nextParams.delete('season');
    else nextParams.set('season', String(season.seasonNumber));
    setSearchParams(nextParams, { replace: true });
    setSeasonMenuOpen(false);
    setOpenEpisodeMenu(null);
    setAioLogoFailed(false);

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

  const isNonBaseSeason = selectedSeasonNumber !== 1 || Boolean(currentSeason?.isSpecials);
  const seasonFallbackHero =
    !backgroundFailed
      ? activeSeasonMedia.heroImageUrl || activeSeasonMedia.posterUrl || undefined
      : undefined;
  const detailHeroUrl = resolvedDetailArtwork.isLoading && isNonBaseSeason
    ? undefined
    : resolvedDetailArtwork.heroUrl || seasonFallbackHero;
  const detailTitleLogoUrl = resolvedDetailArtwork.isLoading && isNonBaseSeason
    ? ''
    : resolvedDetailArtwork.logoUrl || activeSeasonMedia.logoUrl;
  const inLibrary = isInLibrary(anime.id);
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
        onToggleList={() => toggleLibrary(anime.id, displayTitle)}
      />

      {/* 1. Apple TV iOS 26 In-Depth Atmospheric Hero */}
      <div ref={heroContainerRef} className="relative z-10">
        <DetailHeroSection
          key={anime.id}
          anime={anime}
          resolvedId={activeSeasonMedia.effectiveAnimeId}
          resolvedTitle={displayTitle}
          resolvedSubtitle={activeSeasonMedia.subtitle}
          resolvedDescription={activeDescription}
          resolvedReleaseYear={activeSeasonMedia.releaseYear}
          resolvedGenres={activeSeasonMedia.genres}
          resolvedStatus={activeSeasonMedia.status}
          resolvedRating={activeSeasonMedia.rating}
          resolvedAverageScore={activeSeasonMedia.averageScore}
          resolvedWriterCredit={activeSeasonMedia.writer || activeSeasonMedia.director}
          heroImageUrl={detailHeroUrl}
          logoUrl={detailTitleLogoUrl}
          logoAspectRatio={resolvedDetailArtwork.logoAspectRatio}
          usingParentLogoFallback={activeSeasonMedia.usingParentLogoFallback}
          aioMetaResolved={aioMetaResolved}
          isHeroLoading={resolvedDetailArtwork.isLoading && isNonBaseSeason}
          runtimeLabel={runtimeLabel}
          currentSeasonNumber={activeSeasonNumber}
          firstEpisodeNumber={displayedEpisodes[0]?.number ?? 1}
          hideTopNav={stickyHeaderVisible}
          onBackgroundError={() => {
            if (resolvedDetailArtwork.heroUrl) resolvedDetailArtwork.reportHeroError();
            else setBackgroundFailed(true);
          }}
          onLogoError={() => {
            if (resolvedDetailArtwork.logoUrl) resolvedDetailArtwork.reportLogoError();
            else setAioLogoFailed(true);
          }}
          onBack={handleBack}
          onShare={handleShare}
          onPlay={() =>
            openPlayer(
              playerTargetAnimeId,
              playerTargetSeasonNum,
              displayedEpisodes[0]?.number ?? 1
            )
          }
        />
      </div>

      {/* Lower Content Stack fading into Solid Black */}
      <div className="relative z-10 mx-auto max-w-5xl px-5 pt-4 sm:px-8">
        {/* 2. EPISODE CAROUSEL (Series only, clean Apple TV cards) */}
        {showEpisodesSection && (
          <section aria-label="Episodes" className="mt-2 text-left">
            <div data-detail-menu className="relative inline-block">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setSeasonMenuOpen((o) => !o)}
                aria-expanded={seasonMenuOpen}
                className="mb-3.5 flex items-center gap-1.5 text-xl font-bold tracking-tight text-white transition-colors hover:text-[#0A84FF] sm:text-2xl"
              >
                <span>{currentSeason?.label || 'Season 1'}</span>
                <ChevronDown className="h-5 w-5 text-white/60" aria-hidden="true" />
              </motion.button>

              <AnimatePresence>
                {seasonMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    role="menu"
                    aria-label="Select season"
                    className="liquid-glass-surface absolute top-10 left-0 z-20 w-64 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl py-1.5 shadow-2xl"
                  >
                    {availableSeasons.map((season) => {
                      const isSelected =
                        season.seasonNumber === currentSeason?.seasonNumber;
                      const seasonAnime =
                        sequelChain.find((entry) => entry.id === (season.animeId || season.id)) || anime;
                      const seasonDisplayTitle = getSeasonDisplayTitle(season);
                      const showSubtitle = Boolean(
                        season.title &&
                          seasonDisplayTitle !== getAnimeDisplayTitle(seasonAnime, settings.titleLanguage)
                      );

                      return (
                        <button
                          key={`${season.seasonNumber}-${season.id || season.animeId || season.label}`}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          onClick={() => handleSelectSeason(season)}
                          className={`flex w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-white/10 ${
                            isSelected ? 'text-[#0A84FF]' : 'text-white'
                          }`}
                        >
                        {(() => {
                          const isSeasonOwnEntry =
                            season.seasonNumber === 1 ||
                            Boolean(seasonAnime.id && seasonAnime.id !== anime.id);
                          const thumbUrl = isSeasonOwnEntry
                            ? resolveCardThumbnailUrl({
                                anilistPoster: seasonAnime.anilistPoster,
                                posterUrl: season.posterUrl || seasonAnime.posterUrl,
                                anikuraPoster: seasonAnime.anikuraPoster,
                              })
                            : resolveCardThumbnailUrl({
                                posterUrl: season.posterUrl,
                              });
                          if (!thumbUrl) return null;
                          return (
                            <div className="aspect-[2/3] w-8 shrink-0 overflow-hidden rounded-md bg-white/10">
                              <img
                                src={thumbUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </div>
                          );
                        })()}
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">
                              {season.label}
                            </span>
                            {showSubtitle && (
                              <span className="block truncate text-[11px] font-medium text-white/60">
                                {seasonDisplayTitle}
                              </span>
                            )}
                          </div>
                          {isSelected && <Check className="h-4 w-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-3 sm:-mx-8 sm:px-8">
              {displayedEpisodes.map((ep) => {
                const watched = isEpisodeWatched(
                  anime.id,
                  activeSeasonNumber,
                  ep.number
                );
                const menuOpen = openEpisodeMenu === ep.number;

                return (
                  <div
                    key={`${activeSeasonNumber}-${ep.number}`}
                    className="relative w-[150px] shrink-0 sm:w-[178px]"
                  >
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="group relative aspect-[2/3] w-full overflow-hidden rounded-[18px] bg-[#1C1C1E]"
                    >
                      <ArtworkDisplay
                        imageUrl={activeSeasonMedia.posterUrl || ep.imageUrl}
                        alt={`Episode ${ep.number}: ${ep.title}`}
                        anime={activeSeasonAnime}
                        artTheme={ep.artTheme}
                        variant="poster"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20" />

                      <button
                        type="button"
                        onClick={() =>
                          openPlayer(
                            playerTargetAnimeId,
                            playerTargetSeasonNum,
                            ep.number
                          )
                        }
                        aria-label={`Play Episode ${ep.number}: ${ep.title}`}
                        className="absolute inset-0 z-10 flex flex-col justify-between p-3.5 text-left"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold tracking-wider text-white/75 uppercase">
                            Episode {ep.number}
                          </span>
                          {watched && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#0A84FF]/25 px-2 py-0.5 text-[10px] font-semibold text-[#0A84FF]">
                              <CheckCircle2 className="h-3 w-3" />
                              Watched
                            </span>
                          )}
                        </div>

                        <div className="pr-8">
                          <h3 className="truncate text-sm font-bold tracking-tight text-white">
                            {ep.title}
                          </h3>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-white/75">
                            {ep.description}
                          </p>

                          <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-white">
                            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                            <span className="tabular-nums">{ep.duration}</span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-detail-menu
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenEpisodeMenu(menuOpen ? null : ep.number);
                        }}
                        aria-label={`Episode ${ep.number} options`}
                        className="absolute right-2.5 bottom-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </motion.div>

                    {menuOpen && (
                      <div
                        data-detail-menu
                        className="liquid-glass-surface absolute right-2 bottom-12 z-30 w-44 overflow-hidden rounded-xl py-1 shadow-xl"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            toggleEpisodeWatched(
                              anime.id,
                              activeSeasonNumber,
                              ep.number
                            );
                            setOpenEpisodeMenu(null);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                        >
                          {watched ? 'Mark as Unwatched' : 'Mark as Watched'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenEpisodeMenu(null);
                            openPlayer(
                              playerTargetAnimeId,
                              playerTargetSeasonNum,
                              ep.number
                            );
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#0A84FF] hover:bg-white/10"
                        >
                          Play Episode {ep.number}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. TRAILERS CAROUSEL (1-to-1 with Apple TV screenshot) */}
        {trailers.length > 0 && (
          <section
            aria-labelledby="heading-trailers"
            className={`${showEpisodesSection ? 'mt-9' : 'mt-2'} text-left`}
          >
            <h2
              id="heading-trailers"
              className="mb-3.5 flex items-center gap-1 text-xl font-bold tracking-tight text-white sm:text-2xl"
            >
              <span>Trailers</span>
              <ChevronRight className="h-5 w-5 text-white/55" aria-hidden="true" />
            </h2>

            <div className="scrollbar-hide -mx-5 flex gap-3.5 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
              {trailers.map((trailer) => {
                const menuOpen = openTrailerMenu === trailer.id;
                return (
                  <div
                    key={trailer.id}
                    className="relative w-[150px] shrink-0 text-left sm:w-[178px]"
                  >
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="group relative aspect-[2/3] w-full overflow-hidden rounded-[18px] bg-[#1C1C1E]"
                    >
                      <a
                        href={trailer.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Watch ${trailer.title}`}
                        className="block h-full w-full"
                      >
                        <ArtworkDisplay
                          imageUrl={activeSeasonMedia.posterUrl}
                          alt={trailer.title}
                          anime={activeSeasonAnime}
                          artTheme={activeSeasonAnime.artTheme}
                          variant="poster"
                          className={
                            trailer.thumbnailUrl?.includes('hqdefault.jpg')
                              ? 'scale-[1.35]'
                              : ''
                          }
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

                        <div className="absolute right-10 bottom-3 left-3.5">
                          <p className="truncate text-sm font-bold tracking-tight text-white">
                            {trailer.title}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-white/85">
                            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                            <span>Anime</span>
                            {trailer.duration && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{trailer.duration}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </a>

                      <button
                        type="button"
                        data-detail-menu
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setOpenTrailerMenu(menuOpen ? null : trailer.id);
                        }}
                        aria-label={`${trailer.title} options`}
                        className="absolute right-2.5 bottom-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </motion.div>

                    {menuOpen && (
                      <div
                        data-detail-menu
                        className="liquid-glass-surface absolute right-2 bottom-12 z-30 w-44 overflow-hidden rounded-xl py-1 shadow-xl"
                      >
                        <a
                          href={trailer.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpenTrailerMenu(null)}
                          className="block w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                        >
                          Watch Trailer
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenTrailerMenu(null);
                            void handleCopyTrailerUrl(trailer.url, trailer.title);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#0A84FF] hover:bg-white/10"
                        >
                          Copy Trailer Link
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. RELATED CAROUSEL */}
        {relatedCards.length > 0 && (
          <section aria-labelledby="heading-related" className="mt-9 text-left">
            <h2
              id="heading-related"
              className="mb-3.5 flex items-center gap-1 text-xl font-bold tracking-tight text-white sm:text-2xl"
            >
              <span>Related</span>
              <ChevronRight className="h-5 w-5 text-white/55" aria-hidden="true" />
            </h2>
            <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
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

        {/* 5. CAST & CREW CAROUSEL (Image 4 1-to-1) */}
        {activeSeasonMedia.cast.length > 0 && (
          <section aria-labelledby="heading-cast" className="mt-9 text-left">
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
                className="text-xl font-bold tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-2xl"
              >
                Cast &amp; Crew
              </h2>
              <ChevronRight
                className="h-5 w-5 stroke-[2.6] text-white/55 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0A84FF]"
                aria-hidden="true"
              />
            </Link>

            <div className="scrollbar-hide -mx-5 flex gap-3.5 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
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

        {/* 6. ABOUT SECTION (Apple TV Synopsis + Common Sense + Tomatometer Cards) */}
        <section aria-labelledby="heading-about" className="mt-10 text-left">
          <h2
            id="heading-about"
            className="mb-3.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
          >
            About
          </h2>

          <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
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
              aria-label={`Open Tomatometer ${tomatometerData.scorePercent}% review breakdown`}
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
                    {tomatometerData.scorePercent}%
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
                {formatSeasonYear(activeSeasonMedia.season, activeSeasonMedia.releaseYear)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Rated
              </dt>
              <dd className="text-sm text-white/60">{activeSeasonMedia.rating}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Content Advisories
              </dt>
              <dd className="text-sm text-white/60">
                {activeSeasonMedia.contentAdvisories?.join(', ') ||
                  deriveContentAdvisories(effectiveGenres)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Studio
              </dt>
              <dd className="text-sm text-white/60">{activeSeasonMedia.studio}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Based on
              </dt>
              <dd className="text-sm text-white/60">
                {formatAniListSource(activeSeasonMedia.source)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Region of Origin
              </dt>
              <dd className="text-sm text-white/60">{anime.regionOfOrigin}</dd>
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
              <dd className="text-sm text-white/60">Japanese</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Audio
              </dt>
              <dd className="text-sm text-white/60">Japanese, English</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Subtitles
              </dt>
              <dd className="text-sm text-white/60">English</dd>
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
                {formatAniListFormat(activeSeasonMedia.rawFormat || anime.mediaFormat)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Episodes
              </dt>
              <dd className="text-sm tabular-nums text-white/60">
                {activeSeasonMedia.totalEpisodes ?? displayedEpisodes.length}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Episode Length
              </dt>
              <dd className="text-sm text-white/60">{episodeLengthLabel}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Status
              </dt>
              <dd className="text-sm text-white/60">
                {formatAniListStatus(activeSeasonMedia.status)}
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
