import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronDown,
  Share,
  Play,
  Check,
  Plus,
  MoreHorizontal,
  CheckCircle2,
  ExternalLink,
  Link2,
} from 'lucide-react';
import {
  type AnimeEntry,
  type CastMember,
  type EpisodeItem,
} from '../data/mockData';
import { fetchAnimeById } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import { fetchTvdbSeriesEpisodes } from '../api/tvdb';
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
  splitTitleAndSubtitle,
} from '../utils/catalog';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { HeroTitle } from '../components/HeroTitle';
import { WatchListControls } from '../components/WatchListControls';

import {
  loadAniListToTvdbMap,
  useAnimeLogoWaterfall,
} from '../hooks/useAnimeLogoWaterfall';

function XSocialIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-3.5 w-3.5 shrink-0 fill-current"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function CastAvatar({ member }: { member: CastMember }) {
  const [imgError, setImgError] = useState(false);

  if (member.imageUrl && !imgError) {
    return (
      <img
        src={member.imageUrl}
        alt={member.name}
        onError={() => setImgError(true)}
        referrerPolicy="no-referrer"
        className="aspect-square h-20 w-20 rounded-full border border-[#2C2C2E] bg-[#1C1C1E] object-cover sm:h-24 sm:w-24"
      />
    );
  }

  return (
    <div className="flex aspect-square h-20 w-20 items-center justify-center rounded-full border border-[#2C2C2E] bg-[#1C1C1E] text-lg font-bold tracking-tight text-white sm:h-24 sm:w-24 sm:text-xl">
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
    isInLibrary,
    toggleLibrary,
    openPlayer,
    isEpisodeWatched,
    toggleEpisodeWatched,
    showToast,
  } = useAppState();

  const routeAnime = (location.state as { anime?: AnimeEntry } | null)?.anime;
  const fallbackAnime = routeAnime ?? getAnimeById(id);
  const [anime, setAnime] = useState<AnimeEntry>(fallbackAnime);
  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [aioLogoFailed, setAioLogoFailed] = useState(false);
  const [tvdbEpisodes, setTvdbEpisodes] = useState<EpisodeItem[] | null>(null);

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(
    fallbackAnime.seasons[0]?.seasonNumber ?? 1
  );
  const [seasonMenuOpen, setSeasonMenuOpen] = useState(false);
  const [heroActionsOpen, setHeroActionsOpen] = useState(false);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [openEpisodeMenu, setOpenEpisodeMenu] = useState<number | null>(null);

  const {
    logoUrl: waterfallLogoUrl,
    backdropUrl: tmdbBackdropUrl,
    logoAspectRatio: waterfallLogoAspectRatio,
    japaneseTitle: waterfallJapaneseTitle,
    logoLoading,
    logoFailed,
    markLogoFailed,
  } = useAnimeLogoWaterfall(id, fallbackAnime.logoUrl, {
    title: anime.title,
    nativeTitle: anime.nativeTitle,
    releaseYear: anime.releaseYear,
    mediaFormat: anime.mediaFormat,
  });

  useEffect(() => {
    const base = routeAnime ?? getAnimeById(id);
    setAnime(base);
    setAioMeta(null);
    setBackgroundFailed(false);
    setAioLogoFailed(false);
    setTvdbEpisodes(null);
    setSelectedSeasonNum(base.seasons[0]?.seasonNumber ?? 1);
    setSeasonMenuOpen(false);
    setHeroActionsOpen(false);
    setSynopsisExpanded(false);
    setOpenEpisodeMenu(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    if (!id) return;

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

        // Enrich episodes from TVDB v4 when mapped & not a movie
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
    logoFailed: aioMeta ? aioLogoFailed : logoFailed,
    fallbackBackdrop: tmdbBackdropUrl || anime.bannerImage || anime.heroUrl,
    fallbackPoster: anime.posterUrl,
    fallbackLogo: waterfallLogoUrl || anime.logoUrl,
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

  // Only pad if neither AIO Metadata nor TVDB provided real episodes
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
              imageUrl: template?.imageUrl || resolvedMedia.heroImageUrl || resolvedMedia.posterUrl,
              artTheme: anime.artTheme,
            };
          });

  const inLibrary = isInLibrary(anime.id);
  const firstEpisodeWatched = isEpisodeWatched(
    anime.id,
    currentSeason?.seasonNumber ?? 1,
    displayedEpisodes[0]?.number ?? 1
  );
  const { mainTitle, subtitle } = splitTitleAndSubtitle(
    resolvedMedia.title,
    anime.subtitle
  );
  const effectiveLogoUrl = resolvedMedia.logoUrl;
  const displaySubtitle =
    anime.nativeTitle || waterfallJapaneseTitle || subtitle;

  const genreLine = [
    'Animation',
    ...anime.genres.filter(
      (g) => g.toLowerCase() !== 'anime' && g.toLowerCase() !== 'animation'
    ),
  ]
    .slice(0, 3)
    .join(' • ');

  const rawDuration =
    anime.episodeDurationMinutes ||
    currentSeason?.episodes[0]?.duration ||
    '24m';
  const runtimeLabel = formatRuntimeLabel(rawDuration);
  const episodeLengthLabel = formatAppleInformationRuntime(rawDuration);

  const trailers = (anime.trailers ?? []).filter((t) => Boolean(t.url));

  const relatedCards =
    anime.relatedItems && anime.relatedItems.length > 0
      ? anime.relatedItems
      : trendingAnime
          .filter((item) => item.id !== anime.id)
          .slice(0, 6)
          .map((item) => ({
            id: item.id,
            title: item.title,
            nativeTitle: item.nativeTitle || item.subtitle || item.genre,
            posterUrl: item.posterUrl,
            genre: item.genre,
          }));

  const formatBadges = ['HD', 'SUB', 'DUB', 'CC'];
  const effectiveGenres =
    aioMeta?.genres && aioMeta.genres.length > 0 ? aioMeta.genres : anime.genres;
  const aboutGenres = effectiveGenres.map((g) => g.toUpperCase()).join(', ');
  const activeDescription = resolvedMedia.description;
  const trimmedSynopsis =
    synopsisExpanded || activeDescription.length <= 240
      ? activeDescription
      : `${activeDescription.slice(0, 240).replace(/\s+\S*$/, '')}...`;

  const externalSiteLinks = extractExternalSiteLinks(anime.externalLinks);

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

  return (
    <div className="relative min-h-screen bg-black pb-40 text-white">
      {/* 1. Seamless Full-Bleed Hero Backdrop (meta.background -> meta.poster fallback) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[56vh] min-h-[400px] max-h-[580px] overflow-hidden"
      >
        <ArtworkDisplay
          imageUrl={resolvedMedia.heroImageUrl}
          alt={resolvedMedia.title}
          artTheme={anime.artTheme}
          variant="hero"
          onError={() => setBackgroundFailed(true)}
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/25" />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/90 to-transparent" />
      </div>

      {/* Floating Glass Top Navigation */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto flex max-w-7xl items-center justify-between pt-4 pr-4 pl-[72px] sm:pt-5 sm:pr-8 min-[1400px]:pl-8">
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="pointer-events-auto liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
        >
          <ChevronLeft className="h-5 w-5" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleShare}
          aria-label={`Share ${resolvedMedia.title}`}
          className="pointer-events-auto liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
        >
          <Share className="h-4 w-4" />
        </motion.button>
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 mx-auto max-w-7xl px-5 pt-32 sm:px-8 sm:pt-44 lg:pt-52">
        {/* Hero Poster + Logo/Title + Synopsis + Play + Metadata Row */}
        <section aria-label={resolvedMedia.title}>
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-end sm:gap-7">
            <div className="aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#1C1C1E] shadow-2xl sm:w-36 md:w-44">
              <ArtworkDisplay
                imageUrl={resolvedMedia.posterUrl}
                alt={`${resolvedMedia.title} cover art`}
                title={resolvedMedia.posterUrl ? undefined : resolvedMedia.title}
                artTheme={anime.artTheme}
                variant="poster"
              />
            </div>

            <div className="min-w-0 flex-1 text-left">
              <h1 className="sr-only">{resolvedMedia.title}</h1>
              <HeroTitle
                title={mainTitle}
                logoUrl={effectiveLogoUrl}
                logoAspectRatio={aioMeta ? undefined : waterfallLogoAspectRatio}
                loading={aioMeta ? false : logoLoading}
                align="left"
                maxHeightClassName="max-h-[84px] sm:max-h-[112px]"
                textClassName="text-4xl sm:text-5xl md:text-6xl"
                onLogoError={() => {
                  if (aioMeta) {
                    setAioLogoFailed(true);
                  } else {
                    markLogoFailed();
                  }
                }}
              />

              {displaySubtitle && (
                <p className="mt-2 max-w-2xl text-left text-sm font-medium tracking-wide text-gray-200 sm:text-base">
                  {displaySubtitle}
                </p>
              )}

              <p className="mt-2 text-left text-xs font-medium text-gray-300 sm:text-sm">
                {genreLine}
              </p>

              {activeDescription && (
                <p className="mt-3 max-w-2xl line-clamp-3 text-left text-sm leading-relaxed text-gray-200">
                  {activeDescription}
                </p>
              )}
            </div>
          </div>

          {/* Primary Play Pill + WatchListControls (Favorite, Status List, Follow) + More */}
          <div className="relative mt-6 flex w-full flex-wrap items-center justify-start gap-3">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              onClick={() =>
                openPlayer(
                  anime.id,
                  currentSeason?.seasonNumber ?? 1,
                  displayedEpisodes[0]?.number ?? 1
                )
              }
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-8 text-base font-bold tracking-tight text-black shadow-lg sm:flex-none sm:min-w-[260px]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play</span>
            </motion.button>

            <WatchListControls animeId={anime.id} animeTitle={resolvedMedia.title} />

            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setHeroActionsOpen((prev) => !prev)}
              aria-expanded={heroActionsOpen}
              aria-label={`More options for ${anime.title}`}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#2C2C2E]/85 text-white backdrop-blur-xl"
            >
              <MoreHorizontal className="h-5 w-5" />
            </motion.button>

            <AnimatePresence>
              {heroActionsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="liquid-glass-surface absolute top-14 left-0 z-30 w-52 overflow-hidden rounded-2xl py-1 shadow-2xl sm:left-64"
                >
                  <button
                    type="button"
                    onClick={() => {
                      toggleLibrary(anime.id, anime.title);
                      setHeroActionsOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    <span>{inLibrary ? 'In Library' : 'Add to Library'}</span>
                    {inLibrary ? (
                      <Check className="h-4 w-4 text-[#0A84FF]" />
                    ) : (
                      <Plus className="h-4 w-4 text-gray-300" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleEpisodeWatched(
                        anime.id,
                        currentSeason?.seasonNumber ?? 1,
                        1
                      );
                      setHeroActionsOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    <span>
                      {firstEpisodeWatched ? 'Mark E1 Unwatched' : 'Mark E1 Watched'}
                    </span>
                    <CheckCircle2
                      className={`h-4 w-4 ${
                        firstEpisodeWatched ? 'text-[#0A84FF]' : 'text-gray-400'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHeroActionsOpen(false);
                      void handleShare();
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    <span>Share</span>
                    <Share className="h-4 w-4 text-gray-300" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Metadata Row: Year, Duration, Rating Badges, and Format Badges (HD, SUB, DUB, CC) */}
          <div
            aria-label="Metadata and ratings"
            className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-left text-xs font-semibold text-gray-200 sm:text-sm"
          >
            <span className="tabular-nums text-white">{anime.releaseYear}</span>
            <span aria-hidden="true" className="text-gray-500">
              •
            </span>
            <span className="tabular-nums text-gray-200">{runtimeLabel}</span>
            {typeof anime.averageScore === 'number' && (
              <>
                <span aria-hidden="true" className="text-gray-500">
                  •
                </span>
                <span className="tabular-nums text-white">
                  {anime.averageScore}%
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-gray-500">
              •
            </span>
            <span className="inline-flex items-center rounded border border-white/40 px-1.5 py-0.5 text-[11px] leading-none font-semibold tracking-tight text-gray-200">
              {anime.rating}
            </span>
            {formatBadges.map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center rounded border border-white/30 bg-white/10 px-1.5 py-0.5 text-[10px] leading-none font-bold tracking-wide text-gray-200"
              >
                {badge}
              </span>
            ))}
          </div>
        </section>

        {/* 2. EPISODE CAROUSEL (Season 1) */}
        <section aria-label="Episodes" className="mt-10 text-left">
          <div className="relative inline-block">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setSeasonMenuOpen((o) => !o)}
              aria-expanded={seasonMenuOpen}
              className="mb-4 flex items-center gap-1.5 text-3xl font-bold tracking-tight text-white transition-colors hover:text-[#0A84FF]"
            >
              <span>{currentSeason?.label || 'Season 1'}</span>
              <ChevronDown className="h-6 w-6 text-gray-400" />
            </motion.button>

            {seasonMenuOpen && (
              <div className="liquid-glass-surface absolute top-11 left-0 z-20 w-44 overflow-hidden rounded-2xl py-1 shadow-2xl">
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
                  className="relative w-[285px] shrink-0 sm:w-[332px]"
                >
                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]"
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
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/30" />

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
                      className="absolute inset-0 z-10 flex flex-col justify-between p-4 text-left"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-300">
                          EPISODE {ep.number}
                        </span>
                        {watched && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#0A84FF]/25 px-2 py-0.5 text-[10px] font-semibold text-[#0A84FF]">
                            <CheckCircle2 className="h-3 w-3" />
                            Watched
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="truncate text-base font-bold tracking-tight text-white">
                          {ep.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-gray-300">
                          {ep.description}
                        </p>

                        <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-white">
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span className="tabular-nums">{ep.duration}</span>
                        </div>
                      </div>
                    </button>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenEpisodeMenu(menuOpen ? null : ep.number);
                      }}
                      aria-label={`Episode ${ep.number} options`}
                      className="liquid-glass absolute right-3 bottom-3 z-20 flex h-8 w-8 items-center justify-center rounded-full text-white"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </motion.button>
                  </motion.div>

                  {menuOpen && (
                    <div className="liquid-glass-surface absolute right-3 bottom-12 z-30 w-44 overflow-hidden rounded-xl py-1 shadow-xl">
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

        {/* 3. TRAILERS CAROUSEL (only when real trailer URLs exist) */}
        {trailers.length > 0 && (
          <section aria-labelledby="heading-trailers" className="mt-12 text-left">
            <h2
              id="heading-trailers"
              className="mb-4 text-3xl font-bold tracking-tight text-white"
            >
              Trailers
            </h2>

            <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
              {trailers.map((trailer) => (
                <motion.a
                  key={trailer.id}
                  href={trailer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  className="group relative w-[270px] shrink-0 text-left sm:w-[310px]"
                >
                  <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]">
                    <ArtworkDisplay
                      imageUrl={
                        trailer.thumbnailUrl || anime.heroUrl || anime.posterUrl
                      }
                      alt={trailer.title}
                      artTheme={anime.artTheme}
                      variant="landscape"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />

                    <div className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                      <span>Trailer</span>
                      <ExternalLink className="h-3 w-3 text-gray-300" />
                    </div>

                    <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold tracking-tight text-white">
                        {trailer.title}
                      </span>
                      {trailer.duration && (
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-gray-300">
                          {trailer.duration}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.a>
              ))}
            </div>
          </section>
        )}

        {/* 4. RELATED CAROUSEL */}
        {relatedCards.length > 0 && (
          <section aria-labelledby="heading-related" className="mt-12 text-left">
            <h2
              id="heading-related"
              className="mb-4 text-3xl font-bold tracking-tight text-white"
            >
              Related
            </h2>
            <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
              {relatedCards.map((rel) => (
                <motion.div
                  key={rel.id}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  className="w-[144px] shrink-0 sm:w-[166px]"
                >
                  <Link
                    to={`/anime/${rel.id}`}
                    className="block text-left"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]">
                      <ArtworkDisplay
                        imageUrl={rel.posterUrl}
                        alt={rel.title}
                        title={rel.posterUrl ? undefined : rel.title}
                        artTheme={anime.artTheme}
                        variant="poster"
                      />
                    </div>
                    <p className="mt-2 truncate text-sm font-bold tracking-tight text-white">
                      {rel.title}
                    </p>
                    <p className="truncate text-xs text-gray-400">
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
          <section aria-labelledby="heading-cast" className="mt-12 text-left">
            <h2
              id="heading-cast"
              className="mb-4 text-3xl font-bold tracking-tight text-white"
            >
              Cast &amp; Crew
            </h2>
            <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
              {anime.cast.map((member) => (
                <div
                  key={member.id}
                  className="flex w-24 shrink-0 flex-col items-center text-center sm:w-28"
                >
                  <CastAvatar member={member} />
                  <p className="mt-2.5 w-full truncate text-xs font-bold text-white sm:text-sm">
                    {member.name}
                  </p>
                  <p className="w-full truncate text-[11px] text-gray-400 sm:text-xs">
                    {member.character}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}



        {/* 7. ABOUT SECTION */}
        <section aria-labelledby="heading-about" className="mt-12 text-left">
          <h2
            id="heading-about"
            className="mb-4 text-3xl font-bold tracking-tight text-white"
          >
            About
          </h2>

          <div className="rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E] p-5 sm:p-6">
            <h3 className="text-lg font-bold tracking-tight text-white">
              {resolvedMedia.title}
            </h3>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
              {aboutGenres}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-gray-200 sm:text-base">
              <span>{trimmedSynopsis}</span>
              {activeDescription.length > 240 && (
                <button
                  type="button"
                  onClick={() => setSynopsisExpanded((prev) => !prev)}
                  aria-expanded={synopsisExpanded}
                  className="ml-2 inline-flex items-center text-xs font-bold tracking-wide text-white uppercase hover:text-[#0A84FF]"
                >
                  {synopsisExpanded ? 'LESS' : 'MORE'}
                </button>
              )}
            </p>

            {(externalSiteLinks.officialUrl || externalSiteLinks.twitterUrl) && (
              <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-white/10 pt-4">
                {externalSiteLinks.officialUrl && (
                  <a
                    href={externalSiteLinks.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A84FF] hover:underline sm:text-sm"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Official Site</span>
                  </a>
                )}
                {externalSiteLinks.twitterUrl && externalSiteLinks.twitterHandle && (
                  <a
                    href={externalSiteLinks.twitterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A84FF] hover:underline sm:text-sm"
                  >
                    <XSocialIcon />
                    <span>{externalSiteLinks.twitterHandle}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 8. INFORMATION SECTION (Apple TV Style) */}
        <section aria-labelledby="heading-information" className="mt-12 text-left">
          <h2
            id="heading-information"
            className="mb-4 text-3xl font-bold tracking-tight text-white"
          >
            Information
          </h2>

          <dl className="divide-y divide-gray-800 border-b border-gray-800">
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Released
              </dt>
              <dd className="text-sm text-gray-400">
                {formatSeasonYear(anime.season, anime.releaseYear)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Rated
              </dt>
              <dd className="text-sm text-gray-400">{anime.rating}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Content Advisories
              </dt>
              <dd className="text-sm text-gray-400">
                {anime.contentAdvisories?.join(', ') ||
                  deriveContentAdvisories(anime.genres)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Studio
              </dt>
              <dd className="text-sm text-gray-400">{anime.studio}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Based on
              </dt>
              <dd className="text-sm text-gray-400">
                {formatAniListSource(anime.source)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Region of Origin
              </dt>
              <dd className="text-sm text-gray-400">{anime.regionOfOrigin}</dd>
            </div>
          </dl>
        </section>

        {/* 9. LANGUAGES SECTION */}
        <section aria-labelledby="heading-languages" className="mt-12 text-left">
          <h2
            id="heading-languages"
            className="mb-4 text-3xl font-bold tracking-tight text-white"
          >
            Languages
          </h2>

          <dl className="divide-y divide-gray-800 border-b border-gray-800">
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Original Audio
              </dt>
              <dd className="text-sm text-gray-400">Japanese</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Audio
              </dt>
              <dd className="text-sm text-gray-400">Japanese, English</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Subtitles
              </dt>
              <dd className="text-sm text-gray-400">English</dd>
            </div>
          </dl>
        </section>

        {/* 10. DETAILS SECTION */}
        <section aria-labelledby="heading-details" className="mt-12 text-left">
          <h2
            id="heading-details"
            className="mb-4 text-3xl font-bold tracking-tight text-white"
          >
            Details
          </h2>

          <dl className="divide-y divide-gray-800 border-b border-gray-800">
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Format
              </dt>
              <dd className="text-sm text-gray-400">
                {formatAniListFormat(anime.rawFormat || anime.mediaFormat)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Episodes
              </dt>
              <dd className="text-sm tabular-nums text-gray-400">
                {anime.totalEpisodes ?? displayedEpisodes.length}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Episode Length
              </dt>
              <dd className="text-sm text-gray-400">{episodeLengthLabel}</dd>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <dt className="w-40 shrink-0 text-sm font-semibold text-white">
                Status
              </dt>
              <dd className="text-sm text-gray-400">
                {formatAniListStatus(anime.status)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

    </div>
  );
}
