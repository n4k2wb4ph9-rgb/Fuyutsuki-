import { useState, useRef, useEffect } from 'react';
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'framer-motion';
import {
  ChevronLeft,
  Share,
  Play,
  Plus,
  Check,
  CheckCircle2,
  MoreHorizontal,
  ExternalLink,
  Flag,
  Trash2,
} from 'lucide-react';
import type { AnimeEntry, ExternalAnimeRatings } from '../types/anime';
import { useAppState } from '../context/AppStateContext';
import { HeroTitle } from './HeroTitle';
import { RatingMetricsRow } from './RatingMetricsRow';
import {
  buildExternalAnimeUrls,
  deriveAgeRatingLabel,
  deriveExternalRatingMetrics,
  deriveRatingBoxLabel,
  formatCondensedSynopsis,
  formatDetailGenreRow,
  formatPlayButtonLabel,
  splitDetailTitle,
} from '../utils/detailFormatters';
import {
  buildHeroCrossfadeKey,
  buildLogoCrossfadeKey,
  preloadImage,
} from '../services/artworkResolver';

function AgeCheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" aria-hidden="true">
      <circle
        cx="10"
        cy="10"
        r="8.2"
        fill="none"
        stroke="#30D158"
        strokeWidth="1.7"
      />
      <path
        d="M6.4 10.2l2.4 2.4 4.8-5.1"
        fill="none"
        stroke="#30D158"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CrossfadeHeroArt({
  imageUrl,
  alt,
  artKey,
  isLoading = false,
  className,
  onError,
}: {
  imageUrl?: string;
  alt: string;
  artKey: string;
  isLoading?: boolean;
  className: string;
  onError: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [readyArt, setReadyArt] = useState<{ key: string; url: string } | null>(null);
  const requestIdRef = useRef(0);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    if (!imageUrl || isLoading) {
      setReadyArt(null);
      return;
    }
    const controller = new AbortController();
    // Immediately clear old season's art while the new season's art preloads.
    setReadyArt(null);
    preloadImage(imageUrl, controller.signal).then((ok) => {
      if (controller.signal.aborted || requestIdRef.current !== requestId) return;
      if (ok) {
        setReadyArt({ key: artKey, url: imageUrl });
      } else {
        onErrorRef.current();
      }
    });
    return () => {
      controller.abort();
    };
  }, [imageUrl, artKey, isLoading]);

  const activeArt = !isLoading && readyArt && readyArt.key === artKey ? readyArt : null;

  return (
    <div className={`relative h-full w-full bg-black ${className}`}>
      <AnimatePresence mode="sync" initial={false}>
        {activeArt && (
          <motion.img
            key={activeArt.key}
            src={activeArt.url}
            alt={alt}
            referrerPolicy="no-referrer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 h-full w-full"
            style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }}
            onError={() => {
              setReadyArt((prev) => (prev?.key === activeArt.key ? null : prev));
              onError();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

interface DetailHeroSectionProps {
  anime: AnimeEntry;
  resolvedId?: string;
  resolvedTitle: string;
  resolvedSubtitle?: string;
  resolvedDescription: string;
  resolvedReleaseYear?: string;
  resolvedGenres?: string[];
  resolvedStatus?: string;
  resolvedRating?: string;
  resolvedAverageScore?: number;
  resolvedMalId?: number | null;
  resolvedAnilistId?: number | null;
  resolvedExternalRatings?: ExternalAnimeRatings;
  resolvedTmdbVoteAverage?: number | null;
  resolvedWriterCredit?: string;
  heroImageUrl?: string;
  logoUrl?: string;
  logoAspectRatio?: number;
  usingParentLogoFallback?: boolean;
  aioMetaResolved: boolean;
  isHeroLoading?: boolean;
  runtimeLabel: string;
  currentSeasonNumber: number;
  isSpecialsSeason?: boolean;
  firstEpisodeNumber: number;
  seasonEpisodeNumbers?: number[];
  hideTopNav?: boolean;
  isUpcoming?: boolean;
  onToggleSchedule?: () => void;
  onBackgroundError: () => void;
  onLogoError: () => void;
  onBack: () => void;
  onShare: () => void;
  onReport?: () => void;
  onPlay: () => void;
}

export function DetailHeroSection({
  anime,
  resolvedId,
  resolvedTitle,
  resolvedSubtitle,
  resolvedDescription,
  resolvedReleaseYear,
  resolvedGenres,
  resolvedStatus,
  resolvedRating,
  resolvedAverageScore,
  resolvedMalId,
  resolvedAnilistId,
  resolvedExternalRatings,
  resolvedTmdbVoteAverage,
  resolvedWriterCredit,
  heroImageUrl,
  logoUrl,
  logoAspectRatio,
  usingParentLogoFallback = false,
  aioMetaResolved,
  isHeroLoading = false,
  runtimeLabel,
  currentSeasonNumber,
  isSpecialsSeason = false,
  firstEpisodeNumber,
  seasonEpisodeNumbers,
  hideTopNav = false,
  isUpcoming = false,
  onToggleSchedule,
  onBackgroundError,
  onLogoError,
  onBack,
  onShare,
  onReport,
  onPlay,
}: DetailHeroSectionProps) {
  const {
    registerEntries,
    isInLibrary,
    toggleLibrary,
    getWatchStatus,
    setWatchStatus,
    isSeasonWatched,
    toggleSeasonWatched,
  } = useAppState();

  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [actionsExpanded, setActionsExpanded] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const actionRowRef = useRef<HTMLDivElement>(null);

  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const bgParallaxY = useTransform(scrollY, [0, 700], [0, shouldReduceMotion ? 0 : 240]);
  const bgParallaxScale = useTransform(scrollY, [0, 700], [1, shouldReduceMotion ? 1 : 1.09]);

  useEffect(() => {
    setSynopsisExpanded(false);
    setActionsExpanded(false);
    setMoreMenuOpen(false);
  }, [anime.id, resolvedId, currentSeasonNumber]);

  useEffect(() => {
    setMoreMenuOpen(false);
  }, [resolvedId, currentSeasonNumber]);

  useEffect(() => {
    if (!actionsExpanded && !moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (actionRowRef.current && !actionRowRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
        setActionsExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (moreMenuOpen) {
        setMoreMenuOpen(false);
      } else {
        setActionsExpanded(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [actionsExpanded, moreMenuOpen]);

  const actionAnimeId =
    resolvedId && resolvedId !== anime.id
      ? resolvedId
      : currentSeasonNumber !== 1 && anime.mediaFormat !== 'MOVIE'
        ? `${anime.id}:s${currentSeasonNumber}`
        : anime.id;

  const ensureSeasonEntryRegistered = () => {
    if (actionAnimeId !== anime.id && actionAnimeId.includes(':s')) {
      registerEntries([
        {
          ...anime,
          id: actionAnimeId,
          title: resolvedTitle,
          posterUrl: anime.posterUrl,
          heroUrl: heroImageUrl || anime.heroUrl,
        },
      ]);
    }
  };

  const inLibrary = isInLibrary(actionAnimeId);
  const watchStatus = getWatchStatus(actionAnimeId);
  const hasSavedState = inLibrary || Boolean(watchStatus);

  const trackedEpisodes =
    seasonEpisodeNumbers && seasonEpisodeNumbers.length > 0
      ? seasonEpisodeNumbers
      : [firstEpisodeNumber];
  const seasonWatched = isSeasonWatched(
    anime.id,
    currentSeasonNumber,
    trackedEpisodes
  );

  const { mainTitle, subtitle } = splitDetailTitle(
    resolvedTitle,
    resolvedSubtitle ?? anime.subtitle,
    anime.mediaFormat
  );
  const titleNameParts = splitDetailTitle(
    resolvedTitle,
    undefined,
    anime.mediaFormat
  );
  const effectiveGenres = resolvedGenres ?? anime.genres;
  const genreLine = formatDetailGenreRow(anime.mediaFormat, effectiveGenres);
  const condensed = formatCondensedSynopsis(resolvedDescription, 74);
  const effectiveRating = resolvedRating ?? anime.rating;
  const ageRating = deriveAgeRatingLabel(effectiveRating);
  const ratingBox = deriveRatingBoxLabel(effectiveRating);
  const externalMetrics = deriveExternalRatingMetrics({
    ratings: resolvedExternalRatings ?? anime.externalRatings,
    tmdbVoteAverage: resolvedTmdbVoteAverage,
    averageScore: resolvedAverageScore ?? anime.averageScore,
  });
  const effectiveMalId = resolvedMalId ?? anime.malId;
  const effectiveAnilistId = resolvedAnilistId ?? anime.anilistId;
  const { malUrl, anilistUrl } = buildExternalAnimeUrls({
    malId: effectiveMalId,
    anilistId: effectiveAnilistId,
  });
  const writerCredit = resolvedWriterCredit ?? anime.writer ?? anime.director;
  const displayYear = resolvedReleaseYear ?? anime.releaseYear;
  const displayStatus = resolvedStatus ?? anime.status;
  const playLabel = formatPlayButtonLabel(
    anime.mediaFormat,
    currentSeasonNumber,
    firstEpisodeNumber,
    isSpecialsSeason
  );

  const titleCrossfadeTransition = {
    duration: shouldReduceMotion ? 0.01 : 0.45,
    ease: [0.22, 1, 0.36, 1] as const,
  };
  const heroArtKey = buildHeroCrossfadeKey(resolvedId || anime.id, currentSeasonNumber, heroImageUrl);
  const titleArtKey = buildLogoCrossfadeKey(resolvedId || anime.id, currentSeasonNumber, logoUrl);

  return (
    <section aria-label={resolvedTitle} className="relative w-full overflow-hidden bg-black">
      {/* Top Floating Liquid Glass Navigation (< Back & Share) */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 transition-all duration-300 ease-out sm:px-8 sm:pt-5 ${
          hideTopNav ? '-translate-y-2 scale-95 opacity-0' : 'translate-y-0 scale-100 opacity-100'
        }`}
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={onBack}
          tabIndex={hideTopNav ? -1 : 0}
          aria-hidden={hideTopNav}
          aria-label="Go back"
          className={`${
            hideTopNav ? 'pointer-events-none' : 'pointer-events-auto'
          } liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]`}
        >
          <ChevronLeft className="h-5 w-5 -translate-x-[1px] stroke-[2.3]" aria-hidden="true" />
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={onShare}
          tabIndex={hideTopNav ? -1 : 0}
          aria-hidden={hideTopNav}
          aria-label={`Share ${resolvedTitle}`}
          className={`${
            hideTopNav ? 'pointer-events-none' : 'pointer-events-auto'
          } liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]`}
        >
          <Share className="h-[18px] w-[18px] stroke-[2.1]" aria-hidden="true" />
        </motion.button>
      </div>

      {/* Full-bleed TMDB language-neutral poster; the black parent is the failure state. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden bg-black"
      >
        <motion.div
          data-testid="detail-hero-parallax"
          data-season={currentSeasonNumber}
          style={{
            y: bgParallaxY,
            scale: bgParallaxScale,
            willChange: 'transform',
          }}
          className="absolute inset-0 h-full w-full"
        >
          <CrossfadeHeroArt
            artKey={heroArtKey}
            imageUrl={heroImageUrl}
            alt={resolvedTitle}
            isLoading={isHeroLoading}
            onError={onBackgroundError}
            className="h-full w-full"
          />
        </motion.div>
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 40%, transparent 70%)',
          }}
        />
      </div>

      {/* Centered Apple TV Hero Content Stack */}
      <div className="relative z-10 mx-auto flex min-h-[620px] max-w-xl flex-col justify-end px-5 pt-72 pb-6 sm:min-h-[660px] sm:px-8 sm:pt-76 sm:pb-8 lg:min-h-[690px]">
        {/* Centered Title / Clear Logo with Crossfade on Season Switch */}
        <div className="flex flex-col items-center text-center">
          <h1 className="sr-only">{resolvedTitle}</h1>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={titleArtKey}
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -6 }}
              transition={titleCrossfadeTransition}
              className="flex w-full flex-col items-center text-center"
            >
              {logoUrl ? (
                <div className="flex w-full flex-col items-center text-center">
                  <HeroTitle
                    key={titleArtKey}
                    title={mainTitle}
                    logoUrl={logoUrl}
                    logoAspectRatio={logoAspectRatio}
                    mediaFormat={anime.mediaFormat || anime.rawFormat}
                    loading={!aioMetaResolved || isHeroLoading}
                    align="center"
                    maxHeightClassName="max-h-[96px] sm:max-h-[120px]"
                    onLogoError={onLogoError}
                  />
                  {usingParentLogoFallback && titleNameParts.subtitle && (
                    <span className="font-display-cinematic mt-1.5 block text-xs font-semibold uppercase tracking-[0.24em] text-white/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.88)] sm:text-sm">
                      {titleNameParts.subtitle}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <span className="font-display-cinematic block max-w-xl text-balance text-4xl leading-[1.02] font-semibold tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.88)] sm:text-5xl md:text-6xl">
                    {mainTitle}
                  </span>
                  {subtitle && (
                    <span className="font-display-cinematic mt-1 block text-sm font-semibold tracking-[0.18em] text-white/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] sm:text-base">
                      {subtitle}
                    </span>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Clean Genre · Category Line */}
          <p className="mt-2.5 text-center text-[15px] font-semibold tracking-tight text-white drop-shadow-sm">
            {genreLine}
          </p>

          {/* Primary Play Pill + Expandable Frosted Glass Action Buttons */}
          <motion.div
            ref={actionRowRef}
            layout
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            data-testid="detail-hero-actions"
            data-expanded={actionsExpanded}
            className="relative mt-5 flex w-full max-w-full items-center justify-center gap-2.5 sm:gap-3"
          >
            <motion.button
              layout
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={isUpcoming ? onToggleSchedule : onPlay}
              data-testid={isUpcoming ? 'hero-add-to-schedule-btn' : 'hero-play-btn'}
              aria-pressed={isUpcoming ? hasSavedState : undefined}
              className={`flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold tracking-tight text-black shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-colors hover:bg-white/92 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-[16px] ${
                actionsExpanded
                  ? 'min-w-[144px] px-5 sm:min-w-[196px] sm:px-6'
                  : 'min-w-[196px] px-6 sm:min-w-[232px] sm:px-8'
              }`}
            >
              {isUpcoming
                ? hasSavedState
                  ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  : <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                : <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />}
              <span className="whitespace-nowrap">
                {isUpcoming ? hasSavedState ? 'On your schedule' : 'Add to schedule' : playLabel}
              </span>
            </motion.button>

            <AnimatePresence mode="popLayout" initial={false}>
              {!actionsExpanded ? (
                <motion.button
                  key="hero-actions-collapsed"
                  type="button"
                  initial={{ opacity: 0, scale: 0.75 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.75 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setActionsExpanded(true)}
                  aria-expanded={false}
                  aria-label={`Open actions for ${resolvedTitle}`}
                  data-testid="hero-expand-actions-btn"
                  className="flex h-12 w-12 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-xl transition-colors hover:bg-white/15 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <Plus className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                </motion.button>
              ) : (
                <motion.div
                  key="hero-actions-expanded"
                  initial="hidden"
                  animate="visible"
                  exit="hidden"
                  variants={{
                    hidden: {},
                    visible: {
                      transition: {
                        delayChildren: 0.04,
                        staggerChildren: 0.05,
                      },
                    },
                  }}
                  className="relative flex items-center gap-2.5 sm:gap-3"
                >
                  {/* 1. Mark Watched */}
                  <motion.button
                    type="button"
                    variants={{
                      hidden: { opacity: 0, scale: 0.6, x: 12 },
                      visible: {
                        opacity: 1,
                        scale: 1,
                        x: 0,
                        transition: { type: 'spring', stiffness: 420, damping: 28 },
                      },
                    }}
                    onClick={() =>
                      toggleSeasonWatched(
                        anime.id,
                        currentSeasonNumber,
                        trackedEpisodes,
                        resolvedTitle
                      )
                    }
                    aria-pressed={seasonWatched}
                    aria-label={
                      seasonWatched
                        ? `Unmark ${resolvedTitle} as watched`
                        : `Mark ${resolvedTitle} as watched`
                    }
                    data-testid="hero-mark-watched-btn"
                    className={`flex h-12 w-12 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                      seasonWatched
                        ? 'border-white bg-white text-black shadow-md'
                        : 'border-white/15 bg-white/10 text-white backdrop-blur-xl hover:bg-white/15'
                    }`}
                  >
                    {seasonWatched ? (
                      <Check className="h-5 w-5 stroke-[2.7]" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 stroke-[2.1]" aria-hidden="true" />
                    )}
                  </motion.button>

                  {/* 2. Add to List */}
                  <motion.button
                    type="button"
                    variants={{
                      hidden: { opacity: 0, scale: 0.6, x: 12 },
                      visible: {
                        opacity: 1,
                        scale: 1,
                        x: 0,
                        transition: { type: 'spring', stiffness: 420, damping: 28 },
                      },
                    }}
                    onClick={() => {
                      ensureSeasonEntryRegistered();
                      if (hasSavedState) {
                        if (inLibrary) toggleLibrary(actionAnimeId, resolvedTitle);
                        if (watchStatus) setWatchStatus(actionAnimeId, null, resolvedTitle);
                      } else {
                        toggleLibrary(actionAnimeId, resolvedTitle);
                      }
                    }}
                    aria-pressed={hasSavedState}
                    aria-label={
                      hasSavedState
                        ? `Remove ${resolvedTitle} from list`
                        : `Add ${resolvedTitle} to list`
                    }
                    data-testid="hero-add-to-list-btn"
                    className={`flex h-12 w-12 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                      hasSavedState
                        ? 'border-white bg-white text-black shadow-md'
                        : 'border-white/15 bg-white/10 text-white backdrop-blur-xl hover:bg-white/15'
                    }`}
                  >
                    {hasSavedState ? (
                      <Check className="h-5 w-5 stroke-[2.6]" aria-hidden="true" />
                    ) : (
                      <Plus className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                    )}
                  </motion.button>

                  {/* 3. More (...) */}
                  <motion.button
                    type="button"
                    variants={{
                      hidden: { opacity: 0, scale: 0.6, x: 12 },
                      visible: {
                        opacity: 1,
                        scale: 1,
                        x: 0,
                        transition: { type: 'spring', stiffness: 420, damping: 28 },
                      },
                    }}
                    onClick={() => setMoreMenuOpen((prev) => !prev)}
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                    aria-label={`More actions for ${resolvedTitle}`}
                    data-testid="hero-more-actions-btn"
                    className={`flex h-12 w-12 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                      moreMenuOpen
                        ? 'border-white bg-white text-black shadow-md'
                        : 'border-white/15 bg-white/10 text-white backdrop-blur-xl hover:bg-white/15'
                    }`}
                  >
                    <MoreHorizontal className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                  </motion.button>

                  {/* More Popover Sheet */}
                  <AnimatePresence>
                    {moreMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        role="menu"
                        aria-label={`More options for ${resolvedTitle}`}
                        data-testid="hero-more-popover"
                        className="absolute top-14 right-0 z-40 w-56 overflow-hidden rounded-2xl border border-white/15 bg-[#18181B]/90 py-1.5 text-left shadow-2xl backdrop-blur-2xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onShare();
                            setMoreMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                        >
                          <span>Share</span>
                          <Share className="h-4 w-4 opacity-75" aria-hidden="true" />
                        </button>

                        {malUrl && (
                          <a
                            href={malUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            onClick={() => setMoreMenuOpen(false)}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                          >
                            <span>Open on MAL</span>
                            <ExternalLink className="h-4 w-4 opacity-75" aria-hidden="true" />
                          </a>
                        )}

                        {anilistUrl && (
                          <a
                            href={anilistUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            onClick={() => setMoreMenuOpen(false)}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                          >
                            <span>Open on AniList</span>
                            <ExternalLink className="h-4 w-4 opacity-75" aria-hidden="true" />
                          </a>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onReport?.();
                            setMoreMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                        >
                          <span>Report</span>
                          <Flag className="h-4 w-4 opacity-75" aria-hidden="true" />
                        </button>

                        {hasSavedState && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              if (inLibrary) toggleLibrary(actionAnimeId, resolvedTitle);
                              if (watchStatus) setWatchStatus(actionAnimeId, null, resolvedTitle);
                              setMoreMenuOpen(false);
                            }}
                            className="mt-1 flex w-full items-center justify-between border-t border-white/10 px-4 py-2.5 text-xs font-semibold text-red-400 transition-colors hover:bg-white/10"
                          >
                            <span>Remove from Library</span>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* Compact Year, Runtime & Advisory Metadata Row directly under Play */}
        <div
          aria-label="Release year and runtime"
          className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-left text-[14px] font-bold text-white/95 sm:text-[15px]"
        >
          <span className="tabular-nums text-white">
            {displayYear}
            {anime.mediaFormat !== 'MOVIE' && displayStatus === 'RELEASING' ? '–' : ''}
          </span>
          <span className="tabular-nums text-white/90">{runtimeLabel}</span>
          <span className="inline-flex items-center gap-1 tabular-nums text-white/85">
            <AgeCheckIcon />
            <span>{ageRating}</span>
          </span>
          <span className="inline-flex items-center rounded-[4px] border border-white/40 px-1.5 py-[1px] text-[10px] leading-tight font-bold tracking-wider text-white/90 uppercase">
            {ratingBox}
          </span>
        </div>

        {/* Liquid Glass Rating Metrics Row */}
        <RatingMetricsRow
          metrics={externalMetrics}
          malId={effectiveMalId}
          anilistId={effectiveAnilistId}
          className="mt-2.5"
        />

        {/* Writer Credit Line (matching reference screenshots) */}
        {writerCredit && (
          <p className="mt-2 text-left text-[13.5px] leading-snug text-white/95 sm:text-[14px]">
            <span className="font-semibold text-white/55">Writer:</span>{' '}
            <span className="font-semibold text-white">{writerCredit}</span>
          </p>
        )}

        {/* Left-Aligned Synopsis with Inline Frosted MORE / LESS Pill */}
        {resolvedDescription && (
          <div className="mt-3 w-full text-left">
            <p className="text-[14.5px] leading-[1.42] font-medium text-white/95 sm:text-[15px]">
              <span>
                {synopsisExpanded ? resolvedDescription : condensed.preview}
              </span>
              {condensed.isTruncated && (
                <button
                  type="button"
                  onClick={() => setSynopsisExpanded((prev) => !prev)}
                  aria-expanded={synopsisExpanded}
                  className="ml-2 inline-flex align-baseline items-center rounded-full border border-white/15 bg-white/18 px-2.5 py-[2px] text-[10.5px] leading-none font-bold tracking-wider text-white uppercase backdrop-blur-md transition-colors hover:bg-white/28 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  {synopsisExpanded ? 'LESS' : 'MORE'}
                </button>
              )}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
