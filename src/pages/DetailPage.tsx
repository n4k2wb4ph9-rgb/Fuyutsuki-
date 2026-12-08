import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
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
} from '../data/mockData';
import { fetchAnimeById } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import { fetchTvdbSeriesEpisodes, loadAniListToTvdbMap } from '../api/tvdb';
import { useAppState } from '../context/AppStateContext';
import {
  buildSeasonsFromAioVideos,
  resolveDetailHeroMedia,
} from '../utils/aioMetaMapper';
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
import { DetailHeroSection } from '../components/DetailHeroSection';
import {
  AboutSheetModal,
  AgeCheckIcon,
  TomatoScoreIcon,
  type AboutSheetKind,
} from '../components/AboutSheetModal';

function CastAvatar({ member }: { member: CastMember }) {
  const [imgError, setImgError] = useState(false);

  if (member.imageUrl && !imgError) {
    return (
      <img
        src={member.imageUrl}
        alt={member.name}
        onError={() => setImgError(true)}
        referrerPolicy="no-referrer"
        className="aspect-square h-20 w-20 rounded-full border border-white/10 bg-[#1C1C1E] object-cover sm:h-24 sm:w-24"
      />
    );
  }

  return (
    <div className="flex aspect-square h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-[#1C1C1E] text-lg font-bold tracking-tight text-white sm:h-24 sm:w-24 sm:text-xl">
      {member.initials}
    </div>
  );
}

export function DetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    trendingAnime,
    getAnimeById,
    registerEntries,
    openPlayer,
    isEpisodeWatched,
    toggleEpisodeWatched,
    showToast,
  } = useAppState();

  const routeAnime = (location.state as { anime?: AnimeEntry } | null)?.anime;
  const fallbackAnime = routeAnime ?? getAnimeById(id);
  const [anime, setAnime] = useState<AnimeEntry>(fallbackAnime);
  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);
  const [aioMetaResolved, setAioMetaResolved] = useState(false);
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [aioLogoFailed, setAioLogoFailed] = useState(false);
  const [tvdbEpisodes, setTvdbEpisodes] = useState<EpisodeItem[] | null>(null);

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(
    fallbackAnime.seasons[0]?.seasonNumber ?? 1
  );
  const [seasonMenuOpen, setSeasonMenuOpen] = useState(false);
  const [openEpisodeMenu, setOpenEpisodeMenu] = useState<number | null>(null);
  const [openTrailerMenu, setOpenTrailerMenu] = useState<string | null>(null);
  const [activeAboutSheet, setActiveAboutSheet] = useState<AboutSheetKind | null>(null);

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
    const base = routeAnime ?? getAnimeById(id);
    setAnime(base);
    setAioMeta(null);
    setAioMetaResolved(false);
    setBackgroundFailed(false);
    setAioLogoFailed(false);
    setTvdbEpisodes(null);
    setSelectedSeasonNum(base.seasons[0]?.seasonNumber ?? 1);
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
      title: base.title,
      type: base.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!mounted || !meta) return;
        setAioMeta(meta);
        setBackgroundFailed(false);
        setAioLogoFailed(false);
        const mappedSeasons = buildSeasonsFromAioVideos(
          meta.videos,
          base.artTheme,
          `${base.episodeDurationMinutes || 24}m`,
          meta.background || meta.poster || base.heroUrl || base.posterUrl
        );
        if (mappedSeasons.length > 0) {
          setSelectedSeasonNum(mappedSeasons[0].seasonNumber);
        }
        registerEntries([
          {
            ...base,
            title: meta.name || base.title,
            synopsis: meta.description || base.synopsis,
            posterUrl: meta.poster || base.posterUrl,
            bannerImage: meta.background || meta.poster || base.bannerImage,
            heroUrl: meta.background || meta.poster || base.heroUrl,
            logoUrl: meta.logo || base.logoUrl,
            seasons: mappedSeasons.length > 0 ? mappedSeasons : base.seasons,
          },
        ]);
      })
      .catch(() => {
        // Fallback smoothly to AniList / local metadata
      })
      .finally(() => {
        if (mounted) setAioMetaResolved(true);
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
        const enriched = {
          ...detailed,
          relatedIds:
            detailed.relatedIds.length > 0
              ? detailed.relatedIds
              : fallbackRelatedIds,
        };
        setAnime(enriched);
        registerEntries([enriched]);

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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const resolvedMedia = resolveDetailHeroMedia({
    aioMeta,
    backgroundFailed,
    logoFailed: aioLogoFailed,
    fallbackBackdrop: anime.bannerImage || anime.heroUrl,
    fallbackPoster: anime.posterUrl,
    fallbackLogo: '',
    fallbackTitle: anime.title,
    fallbackDescription: anime.synopsis,
  });

  const aioSeasons =
    aioMeta && aioMeta.videos.length > 0
      ? buildSeasonsFromAioVideos(
          aioMeta.videos,
          anime.artTheme,
          `${anime.episodeDurationMinutes || 24}m`,
          resolvedMedia.heroImageUrl || resolvedMedia.posterUrl
        )
      : [];

  const availableSeasons = aioSeasons.length > 0 ? aioSeasons : anime.seasons;

  const currentSeason =
    availableSeasons.find((s) => s.seasonNumber === selectedSeasonNum) ??
    availableSeasons[0];

  const baseEpisodes =
    aioSeasons.length > 0
      ? currentSeason?.episodes ?? []
      : tvdbEpisodes &&
          tvdbEpisodes.length > 0 &&
          (currentSeason?.seasonNumber ?? 1) === 1
        ? tvdbEpisodes
        : currentSeason?.episodes ?? [];

  const displayedEpisodes: EpisodeItem[] =
    aioSeasons.length > 0 || anime.mediaFormat === 'MOVIE'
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
              description: template?.description || resolvedMedia.description || '',
              imageUrl:
                template?.imageUrl ||
                resolvedMedia.heroImageUrl ||
                resolvedMedia.posterUrl,
              artTheme: anime.artTheme,
            };
          });

  const showEpisodesSection =
    anime.mediaFormat !== 'MOVIE' && displayedEpisodes.length > 0;

  const rawDuration =
    anime.episodeDurationMinutes ||
    currentSeason?.episodes[0]?.duration ||
    '24m';
  const runtimeLabel = formatRuntimeLabel(rawDuration);
  const episodeLengthLabel = formatAppleInformationRuntime(rawDuration);

  const trailers = (anime.trailers ?? []).filter((t) => Boolean(t.url));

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
      genre: item.genre,
    }));
  const relatedCards = [...primaryRelated, ...fallbackRelated];

  const effectiveGenres =
    aioMeta?.genres && aioMeta.genres.length > 0 ? aioMeta.genres : anime.genres;
  const aboutGenres = effectiveGenres.map((g) => g.toUpperCase()).join(', ');
  const activeDescription = resolvedMedia.description;
  const externalSiteLinks = extractExternalSiteLinks(anime.externalLinks);

  const commonSenseData = deriveCommonSenseCardData({
    rating: anime.rating,
    genres: effectiveGenres,
    contentAdvisories: anime.contentAdvisories,
  });
  const tomatometerData = deriveTomatometerCardData({
    averageScore: anime.averageScore,
    id: anime.id,
  });

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      showToast(`Copied link to ${resolvedMedia.title}`);
    } catch {
      showToast(`Ready to share ${resolvedMedia.title}`);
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

  return (
    <div className="relative min-h-screen bg-black pb-16 text-white">
      {/* 1. Apple TV iOS 26 In-Depth Atmospheric Hero */}
      <DetailHeroSection
        anime={anime}
        resolvedTitle={resolvedMedia.title}
        resolvedDescription={activeDescription}
        heroImageUrl={resolvedMedia.heroImageUrl}
        posterUrl={resolvedMedia.posterUrl}
        logoUrl={resolvedMedia.logoUrl}
        aioMetaResolved={aioMetaResolved}
        runtimeLabel={runtimeLabel}
        currentSeasonNumber={currentSeason?.seasonNumber ?? 1}
        firstEpisodeNumber={displayedEpisodes[0]?.number ?? 1}
        onBackgroundError={() => setBackgroundFailed(true)}
        onLogoError={() => setAioLogoFailed(true)}
        onBack={handleBack}
        onShare={handleShare}
        onPlay={() =>
          openPlayer(
            anime.id,
            currentSeason?.seasonNumber ?? 1,
            displayedEpisodes[0]?.number ?? 1
          )
        }
      />

      {/* Pure Black Lower Content Stack */}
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

              {seasonMenuOpen && (
                <div className="liquid-glass-surface absolute top-10 left-0 z-20 w-44 overflow-hidden rounded-2xl py-1 shadow-2xl">
                  {availableSeasons.map((season) => (
                    <button
                      key={season.seasonNumber}
                      type="button"
                      onClick={() => {
                        setSelectedSeasonNum(season.seasonNumber);
                        setSeasonMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-white/10 ${
                        season.seasonNumber === currentSeason?.seasonNumber
                          ? 'text-[#0A84FF]'
                          : 'text-white'
                      }`}
                    >
                      <span>{season.label}</span>
                      {season.seasonNumber === currentSeason?.seasonNumber && (
                        <Check className="h-4 w-4" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-3 sm:-mx-8 sm:px-8">
              {displayedEpisodes.map((ep) => {
                const watched = isEpisodeWatched(
                  anime.id,
                  currentSeason?.seasonNumber ?? 1,
                  ep.number
                );
                const menuOpen = openEpisodeMenu === ep.number;

                return (
                  <div
                    key={ep.number}
                    className="relative w-[260px] shrink-0 sm:w-[310px]"
                  >
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="group relative aspect-video w-full overflow-hidden rounded-[18px] bg-[#1C1C1E]"
                    >
                      <ArtworkDisplay
                        imageUrl={
                          ep.imageUrl ||
                          resolvedMedia.heroImageUrl ||
                          resolvedMedia.posterUrl
                        }
                        alt={`Episode ${ep.number}: ${ep.title}`}
                        artTheme={ep.artTheme}
                        variant="landscape"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20" />

                      <button
                        type="button"
                        onClick={() =>
                          openPlayer(
                            anime.id,
                            currentSeason?.seasonNumber ?? 1,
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
                              currentSeason?.seasonNumber ?? 1,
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
                              anime.id,
                              currentSeason?.seasonNumber ?? 1,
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
                    className="relative w-[240px] shrink-0 text-left sm:w-[292px]"
                  >
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="group relative aspect-[16/10] w-full overflow-hidden rounded-[18px] bg-[#1C1C1E]"
                    >
                      <a
                        href={trailer.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Watch ${trailer.title}`}
                        className="block h-full w-full"
                      >
                        <ArtworkDisplay
                          imageUrl={
                            trailer.thumbnailUrl ||
                            resolvedMedia.heroImageUrl ||
                            resolvedMedia.posterUrl
                          }
                          alt={trailer.title}
                          artTheme={anime.artTheme}
                          variant="landscape"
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
                        artTheme={anime.artTheme}
                        variant="poster"
                      />
                    </div>
                    <p className="mt-1.5 truncate text-xs font-semibold tracking-tight text-white sm:text-sm">
                      {rel.title}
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
        {anime.cast.length > 0 && (
          <section aria-labelledby="heading-cast" className="mt-9 text-left">
            <h2
              id="heading-cast"
              className="mb-3.5 flex items-center gap-1 text-xl font-bold tracking-tight text-white sm:text-2xl"
            >
              <span>Cast &amp; Crew</span>
              <ChevronRight className="h-5 w-5 text-white/55" aria-hidden="true" />
            </h2>
            <div className="scrollbar-hide -mx-5 flex gap-3.5 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
              {anime.cast.map((member) => (
                <div
                  key={member.id}
                  className="flex w-22 shrink-0 flex-col items-center text-center sm:w-26"
                >
                  <CastAvatar member={member} />
                  <p className="mt-2 w-full truncate text-xs font-semibold text-white sm:text-sm">
                    {member.name}
                  </p>
                  <p className="w-full truncate text-[11px] text-white/55 sm:text-xs">
                    {member.character}
                  </p>
                </div>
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
              aria-label={`Read full synopsis for ${resolvedMedia.title}`}
              className="flex min-h-[172px] w-[224px] shrink-0 flex-col justify-between rounded-2xl bg-[#1C1C1E] p-4 text-left transition-colors hover:bg-[#242428] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[260px]"
            >
              <div>
                <h3 className="truncate text-[15px] font-bold tracking-tight text-white">
                  {resolvedMedia.title}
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
              className="flex min-h-[172px] w-[176px] shrink-0 flex-col justify-between rounded-2xl bg-[#1C1C1E] p-4 text-left transition-colors hover:bg-[#242428] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[200px]"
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
              className="flex min-h-[172px] w-[176px] shrink-0 flex-col justify-between rounded-2xl bg-[#1C1C1E] p-4 text-left transition-colors hover:bg-[#242428] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:w-[200px]"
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
                {formatSeasonYear(anime.season, anime.releaseYear)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Rated
              </dt>
              <dd className="text-sm text-white/60">{anime.rating}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Content Advisories
              </dt>
              <dd className="text-sm text-white/60">
                {anime.contentAdvisories?.join(', ') ||
                  deriveContentAdvisories(anime.genres)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Studio
              </dt>
              <dd className="text-sm text-white/60">{anime.studio}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Based on
              </dt>
              <dd className="text-sm text-white/60">
                {formatAniListSource(anime.source)}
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
                {formatAniListFormat(anime.rawFormat || anime.mediaFormat)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Episodes
              </dt>
              <dd className="text-sm tabular-nums text-white/60">
                {anime.totalEpisodes ?? displayedEpisodes.length}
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
                {formatAniListStatus(anime.status)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Apple TV About Folder / Sheet Modal */}
      <AboutSheetModal
        activeSheet={activeAboutSheet}
        onClose={() => setActiveAboutSheet(null)}
        title={resolvedMedia.title}
        genresLabel={aboutGenres}
        description={activeDescription}
        ratingLabel={deriveRatingBoxLabel(anime.rating)}
        commonSense={commonSenseData}
        tomatometer={tomatometerData}
        officialUrl={externalSiteLinks.officialUrl}
        twitterUrl={externalSiteLinks.twitterUrl}
        twitterHandle={externalSiteLinks.twitterHandle}
      />
    </div>
  );
}
