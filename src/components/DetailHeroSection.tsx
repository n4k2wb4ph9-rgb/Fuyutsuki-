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
  Info,
} from 'lucide-react';
import type { AnimeEntry, ExternalAnimeRatings } from '../types/anime';
import { useAppState } from '../context/AppStateContext';
import { HeroTitle } from './HeroTitle';
import { RatingMetricsRow } from './RatingMetricsRow';
import { WATCH_STATUS_LABELS } from '../utils/catalog';
import {
  deriveAgeRatingLabel,
  deriveExternalRatingMetrics,
  deriveRatingBoxLabel,
  formatCondensedSynopsis,
  formatDetailGenreRow,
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
        onError();
      }
    });
    return () => {
      controller.abort();
    };
  }, [imageUrl, artKey, isLoading, onError]);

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
            style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 30%' }}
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
  resolvedFormat?: string;
  resolvedRating?: string;
  resolvedAverageScore?: number;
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
  firstEpisodeNumber: number;
  hideTopNav?: boolean;
  onBackgroundError: () => void;
  onLogoError: () => void;
  onBack: () => void;
  onShare: () => void;
  onPlay: () => void;
  onOpenTracking?: () => void;
  onOpenInfo?: () => void;
  continueWatching?: {
    progressPercent: number;
    remainingLabel: string;
    episodeNumber: number;
    resumeSeconds?: number;
  } | null;
  onResume?: (episodeNumber: number, resumeSeconds?: number) => void;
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
  resolvedFormat,
  resolvedRating,
  resolvedAverageScore,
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
  firstEpisodeNumber,
  hideTopNav = false,
  isUnreleased = false,
  onBackgroundError,
  onLogoError,
  onBack,
  onShare,
  onPlay,
  onOpenTracking,
  onOpenInfo,
  continueWatching,
  onResume,
}: DetailHeroSectionProps & { isUnreleased?: boolean }) {
  const {
    isInLibrary,
    getWatchStatus,
    isScheduledShow,
    toggleScheduleShow,
  } = useAppState();

  const scheduleTargetId = resolvedId || anime.id;
  const scheduled = isScheduledShow(scheduleTargetId);
  const unreleased = isUnreleased || resolvedStatus === 'NOT_YET_RELEASED';

  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const bgParallaxY = useTransform(scrollY, [0, 700], [0, shouldReduceMotion ? 0 : 240]);
  const bgParallaxScale = useTransform(scrollY, [0, 700], [1, shouldReduceMotion ? 1 : 1.09]);
  useEffect(() => {
    setSynopsisExpanded(false);
  }, [anime.id]);

  const inLibrary = isInLibrary(anime.id);
  const watchStatus = getWatchStatus(anime.id);

  const effectiveFormat = resolvedFormat || anime.mediaFormat || anime.rawFormat;
  const { mainTitle, subtitle } = splitDetailTitle(
    resolvedTitle,
    resolvedSubtitle ?? anime.subtitle,
    effectiveFormat
  );
  const titleNameParts = splitDetailTitle(
    resolvedTitle,
    undefined,
    effectiveFormat
  );
  const effectiveGenres = resolvedGenres ?? anime.genres;
  const genreLine = formatDetailGenreRow(effectiveFormat, effectiveGenres);
  const condensed = formatCondensedSynopsis(resolvedDescription, 74);
  const effectiveRating = resolvedRating ?? anime.rating;
  const ageRating = deriveAgeRatingLabel(effectiveRating);
  const ratingBox = deriveRatingBoxLabel(effectiveRating);
  const externalMetrics = deriveExternalRatingMetrics({
    ratings: resolvedExternalRatings ?? anime.externalRatings,
    tmdbVoteAverage: resolvedTmdbVoteAverage,
    averageScore: resolvedAverageScore ?? anime.averageScore,
  });
  const writerCredit = resolvedWriterCredit ?? anime.writer ?? anime.director;
  const displayYear = resolvedReleaseYear ?? anime.releaseYear;
  const displayStatus = resolvedStatus ?? anime.status;
  const playLabel =
    effectiveFormat === 'MOVIE'
      ? 'Play Movie'
      : `Play S${currentSeasonNumber} E${firstEpisodeNumber}`;
  const hasSavedState = inLibrary || Boolean(watchStatus);

  const titleCrossfadeTransition = {
    duration: shouldReduceMotion ? 0.01 : 0.45,
    ease: [0.22, 1, 0.36, 1] as const,
  };
  const heroArtKey = buildHeroCrossfadeKey(resolvedId || anime.id, currentSeasonNumber, heroImageUrl);
  const titleArtKey = buildLogoCrossfadeKey(resolvedId || anime.id, currentSeasonNumber, logoUrl);

  return (
    <section aria-label={resolvedTitle} className="relative w-full overflow-hidden bg-black">
      {/* Top Floating Navigation (< Back & Share) */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto flex max-w-7xl items-center justify-between px-4 pt-4 transition-all duration-300 ease-out sm:px-8 sm:pt-5 ${
          hideTopNav ? '-translate-y-2 scale-95 opacity-0' : 'translate-y-0 scale-100 opacity-100'
        }`}
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onBack}
          tabIndex={hideTopNav ? -1 : 0}
          aria-hidden={hideTopNav}
          aria-label="Go back"
          className={`${
            hideTopNav ? 'pointer-events-none' : 'pointer-events-auto'
          } flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-black/75`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onShare}
          tabIndex={hideTopNav ? -1 : 0}
          aria-hidden={hideTopNav}
          aria-label={`Share ${resolvedTitle}`}
          className={`${
            hideTopNav ? 'pointer-events-none' : 'pointer-events-auto'
          } flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-black/75`}
        >
          <Share className="h-[18px] w-[18px]" aria-hidden="true" />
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
                    mediaFormat={effectiveFormat}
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

          {/* Primary Action Row: Play / Continue Watching / Add to Schedule */}
          <div className="mt-5 flex w-full max-w-sm items-center justify-center gap-2.5">
            {unreleased ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => toggleScheduleShow(scheduleTargetId, resolvedTitle)}
                aria-label={scheduled ? `Remove ${resolvedTitle} from schedule` : `Add ${resolvedTitle} to schedule`}
                className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold tracking-tight shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-colors ${
                  scheduled
                    ? 'border border-white bg-white text-black hover:bg-white/90'
                    : 'border border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20'
                }`}
              >
                {scheduled ? <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" /> : <Plus className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />}
                <span className="whitespace-nowrap">{scheduled ? 'On your schedule' : 'Add to schedule'}</span>
              </motion.button>
            ) : continueWatching && onResume ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() =>
                  onResume(continueWatching.episodeNumber, continueWatching.resumeSeconds)
                }
                aria-label={`Continue watching episode ${continueWatching.episodeNumber}, ${continueWatching.remainingLabel} left`}
                className="flex h-12 flex-1 items-center gap-3 rounded-full bg-white px-5 text-black shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-colors hover:bg-white/90"
              >
                <Play className="h-4 w-4 shrink-0 fill-current text-black" aria-hidden="true" />
                <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-black/20">
                  <div
                    className="h-full rounded-full bg-black transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(4, Math.round(continueWatching.progressPercent)))}%`,
                    }}
                  />
                </div>
                <span className="shrink-0 text-xs font-bold tracking-tight text-black tabular-nums">
                  {continueWatching.remainingLabel}
                </span>
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onPlay}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-bold tracking-tight text-black shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-colors hover:bg-white/90"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span className="whitespace-nowrap">{playLabel}</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                if (onOpenTracking) onOpenTracking();
              }}
              aria-label={
                hasSavedState
                  ? `Manage ${resolvedTitle} in Watch List`
                  : `Add ${resolvedTitle} to Watch List`
              }
              title={
                watchStatus
                  ? `Status: ${WATCH_STATUS_LABELS[watchStatus]}`
                  : inLibrary
                    ? 'In Library'
                    : 'Add to Watch List'
              }
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition-colors ${
                hasSavedState
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-black/55 text-white backdrop-blur-md hover:border-white/35 hover:bg-black/75'
              }`}
            >
              {hasSavedState ? (
                <Check className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
              ) : (
                <Plus className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
              )}
            </motion.button>

            {onOpenInfo && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onOpenInfo}
                aria-label={`Information for ${resolvedTitle}`}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-black/75"
              >
                <Info className="h-5 w-5 stroke-[2]" aria-hidden="true" />
              </motion.button>
            )}
          </div>
        </div>

        {/* Compact Year, Runtime & Advisory Metadata Row directly under Play */}
        <div
          aria-label="Release year and runtime"
          className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-left text-[14px] font-bold text-white/95 sm:text-[15px]"
        >
          <span className="tabular-nums text-white">
            {displayYear}
            {effectiveFormat !== 'MOVIE' && displayStatus === 'RELEASING' ? '–' : ''}
          </span>
          {runtimeLabel && (
            <span className="tabular-nums text-white/90">{runtimeLabel}</span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums text-white/85">
            <AgeCheckIcon />
            <span>{ageRating}</span>
          </span>
          <span className="inline-flex items-center rounded-md border border-white/25 bg-white/10 px-1.5 py-[1px] text-[10px] leading-tight font-bold tracking-wider text-white/95 uppercase">
            {ratingBox}
          </span>
        </div>

        {/* Feature 3: Horizontally Scrollable External Rating Metrics Row */}
        <RatingMetricsRow
          metrics={externalMetrics}
          className="mt-2.5 -mx-5 px-5 sm:mx-0 sm:px-0"
        />

        {/* Writer Credit Line (matching reference screenshots) */}
        {writerCredit && (
          <p className="mt-2 text-left text-[13.5px] leading-snug text-white/95 sm:text-[14px]">
            <span className="font-semibold text-white/55">Writer:</span>{' '}
            <span className="font-semibold text-white">{writerCredit}</span>
          </p>
        )}

        {/* Left-Aligned Synopsis with Inline Compact MORE / LESS pill */}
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
                  className="ml-2 inline-flex align-baseline items-center rounded-full border border-white/20 bg-white/10 px-2.5 py-[2px] text-[10.5px] leading-none font-bold tracking-wider text-white uppercase backdrop-blur-sm transition-colors hover:bg-white hover:text-black"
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
