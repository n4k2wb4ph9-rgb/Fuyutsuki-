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
  Heart,
  Bell,
  CheckCircle2,
} from 'lucide-react';
import type { AnimeEntry } from '../data/mockData';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from './ArtworkDisplay';
import { HeroTitle } from './HeroTitle';
import { RatingMetricsRow } from './RatingMetricsRow';
import { WATCH_STATUS_LABELS, type WatchStatus } from '../utils/catalog';
import {
  deriveAgeRatingLabel,
  deriveExternalRatingMetrics,
  deriveRatingBoxLabel,
  formatCondensedSynopsis,
  formatDetailGenreRow,
  splitDetailTitle,
} from '../utils/detailFormatters';

const STATUS_OPTIONS: WatchStatus[] = [
  'watching',
  'planToWatch',
  'completed',
  'paused',
  'dropped',
];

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
  artTheme,
  anime,
  className,
  strictWideArtwork,
  onError,
}: {
  imageUrl?: string;
  alt: string;
  artTheme: AnimeEntry['artTheme'];
  anime: AnimeEntry;
  className: string;
  strictWideArtwork?: boolean;
  onError: () => void;
}) {
  const [activeUrl, setActiveUrl] = useState<string | undefined>(imageUrl);
  const [incomingUrl, setIncomingUrl] = useState<string | undefined>(undefined);
  const [incomingVisible, setIncomingVisible] = useState(false);

  useEffect(() => {
    if (!imageUrl) {
      setActiveUrl(undefined);
      setIncomingUrl(undefined);
      setIncomingVisible(false);
      return;
    }
    if (imageUrl === activeUrl) {
      setIncomingUrl(undefined);
      setIncomingVisible(false);
      return;
    }
    setIncomingUrl(imageUrl);
    setIncomingVisible(false);
  }, [imageUrl, activeUrl]);

  useEffect(() => {
    if (!incomingUrl || !incomingVisible) return;
    const timer = window.setTimeout(() => {
      setActiveUrl(incomingUrl);
      setIncomingUrl(undefined);
      setIncomingVisible(false);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [incomingUrl, incomingVisible]);

  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">
        <ArtworkDisplay
          imageUrl={activeUrl}
          alt={alt}
          anime={anime}
          artTheme={artTheme}
          variant="hero"
          strictWideArtwork={strictWideArtwork}
          onError={onError}
          className={className}
        />
      </div>
      {incomingUrl && (
        <div
          className={`absolute inset-0 transition-opacity duration-500 ease-out ${
            incomingVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <ArtworkDisplay
            imageUrl={incomingUrl}
            alt={alt}
            anime={anime}
            artTheme={artTheme}
            variant="hero"
            strictWideArtwork={strictWideArtwork}
            onLoad={() => setIncomingVisible(true)}
            onError={() => {
              setIncomingUrl(undefined);
              setIncomingVisible(false);
              onError();
            }}
            className={className}
          />
        </div>
      )}
    </div>
  );
}

interface DetailHeroSectionProps {
  anime: AnimeEntry;
  artworkSource?: AnimeEntry;
  resolvedId?: string;
  resolvedTitle: string;
  resolvedSubtitle?: string;
  resolvedDescription: string;
  resolvedReleaseYear?: string;
  resolvedGenres?: string[];
  resolvedStatus?: string;
  resolvedRating?: string;
  resolvedAverageScore?: number;
  resolvedWriterCredit?: string;
  heroImageUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  usingParentLogoFallback?: boolean;
  aioMetaResolved: boolean;
  runtimeLabel: string;
  currentSeasonNumber: number;
  firstEpisodeNumber: number;
  hideTopNav?: boolean;
  onBackgroundError: () => void;
  onLogoError: () => void;
  onBack: () => void;
  onShare: () => void;
  onPlay: () => void;
}

export function DetailHeroSection({
  anime,
  artworkSource = anime,
  resolvedId,
  resolvedTitle,
  resolvedSubtitle,
  resolvedDescription,
  resolvedReleaseYear,
  resolvedGenres,
  resolvedStatus,
  resolvedRating,
  resolvedAverageScore,
  resolvedWriterCredit,
  heroImageUrl,
  posterUrl,
  logoUrl,
  usingParentLogoFallback = false,
  aioMetaResolved,
  runtimeLabel,
  currentSeasonNumber,
  firstEpisodeNumber,
  hideTopNav = false,
  onBackgroundError,
  onLogoError,
  onBack,
  onShare,
  onPlay,
}: DetailHeroSectionProps) {
  const {
    isInLibrary,
    toggleLibrary,
    isFavorite,
    toggleFavorite,
    isFollowing,
    toggleFollow,
    getWatchStatus,
    setWatchStatus,
    isEpisodeWatched,
    toggleEpisodeWatched,
  } = useAppState();

  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const bgParallaxY = useTransform(scrollY, [0, 700], [0, shouldReduceMotion ? 0 : 240]);
  const bgParallaxScale = useTransform(
    scrollY,
    [0, 700],
    [1, shouldReduceMotion ? 1 : 1.09]
  );
  const bgParallaxOpacity = useTransform(
    scrollY,
    [0, 620],
    [1, shouldReduceMotion ? 1 : 0.42]
  );

  useEffect(() => {
    setSynopsisExpanded(false);
    setWatchlistOpen(false);
  }, [anime.id]);

  useEffect(() => {
    if (!watchlistOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setWatchlistOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWatchlistOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [watchlistOpen]);

  const inLibrary = isInLibrary(anime.id);
  const fav = isFavorite(anime.id);
  const following = isFollowing(anime.id);
  const watchStatus = getWatchStatus(anime.id);
  const firstEpisodeWatched = isEpisodeWatched(
    anime.id,
    currentSeasonNumber,
    firstEpisodeNumber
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
  const effectiveGenres =
    resolvedGenres && resolvedGenres.length > 0 ? resolvedGenres : anime.genres;
  const genreLine = formatDetailGenreRow(anime.mediaFormat, effectiveGenres);
  const condensed = formatCondensedSynopsis(resolvedDescription, 74);
  const effectiveRating = resolvedRating || anime.rating;
  const ageRating = deriveAgeRatingLabel(effectiveRating);
  const ratingBox = deriveRatingBoxLabel(effectiveRating);
  const externalMetrics = deriveExternalRatingMetrics({
    averageScore: resolvedAverageScore ?? anime.averageScore,
    id: resolvedId || anime.id,
  });
  const writerCredit = resolvedWriterCredit ?? anime.writer ?? anime.director;
  const displayYear = resolvedReleaseYear || anime.releaseYear;
  const displayStatus = resolvedStatus || anime.status;
  const playLabel =
    anime.mediaFormat === 'MOVIE'
      ? 'Play'
      : `Play S${currentSeasonNumber} E${firstEpisodeNumber}`;
  const hasSavedState = inLibrary || Boolean(watchStatus);

  const titleCrossfadeTransition = {
    duration: shouldReduceMotion ? 0.01 : 0.45,
    ease: [0.22, 1, 0.36, 1] as const,
  };
  const mobileArtUrl = heroImageUrl;
  const desktopArtUrl = heroImageUrl;
  const artworkAnime: AnimeEntry = {
    ...artworkSource,
    title: resolvedTitle,
    posterUrl: posterUrl || artworkSource.posterUrl,
    bannerImage: heroImageUrl || artworkSource.anikuraBanner || undefined,
    heroUrl: heroImageUrl || artworkSource.anikuraBanner || undefined,
    anikuraBanner: artworkSource.anikuraBanner || heroImageUrl,
  };
  const titleArtKey = `s${currentSeasonNumber}:${logoUrl || ''}:${mainTitle}:${titleNameParts.subtitle || ''}`;

  return (
    <section aria-label={resolvedTitle} className="relative w-full overflow-hidden bg-transparent">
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

      {/* Full-Bleed Edge-to-Edge Artwork Backdrop with Scroll Parallax Depth */}
      <div
        aria-hidden="true"
        className="apple-tv-hero-photo-fade pointer-events-none absolute inset-0 overflow-hidden"
      >
        <motion.div
          data-testid="detail-hero-parallax"
          data-season={currentSeasonNumber}
          style={{
            y: bgParallaxY,
            scale: bgParallaxScale,
            opacity: bgParallaxOpacity,
            willChange: 'transform, opacity',
          }}
          className="absolute inset-x-0 -top-6 bottom-0 origin-center"
        >
          {/* Mobile portrait-first framing (1-to-1 with Apple TV iOS vertical key visual) */}
          <div className="relative h-full w-full sm:hidden">
            <CrossfadeHeroArt
              key={`mobile-${anime.id}`}
              imageUrl={mobileArtUrl}
              alt={resolvedTitle}
              anime={artworkAnime}
              artTheme={artworkAnime.artTheme}
              strictWideArtwork
              onError={onBackgroundError}
              className="h-full w-full object-cover object-top"
            />
          </div>

          {/* Desktop & tablet widescreen cinematic framing */}
          <div className="relative hidden h-full w-full sm:block">
            <CrossfadeHeroArt
              key={`desktop-${anime.id}`}
              imageUrl={desktopArtUrl}
              alt={resolvedTitle}
              anime={artworkAnime}
              artTheme={artworkAnime.artTheme}
              strictWideArtwork
              onError={onBackgroundError}
              className="h-full w-full object-cover object-[50%_22%]"
            />
          </div>
        </motion.div>

        {/* Subtle Top Safe-Area Legibility Scrim */}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/40 via-black/10 to-transparent" />

        {/* Clean In-Depth Progressive Optical Blur + Atmospheric Scrim */}
        <div className="apple-tv-in-depth-blur absolute inset-x-0 bottom-0 h-[56%]" />
        <div className="apple-tv-in-depth-scrim absolute inset-0" />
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
                    title={mainTitle}
                    logoUrl={logoUrl}
                    loading={!aioMetaResolved}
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

          {/* Primary Play Pill + Circular Watchlist (+) Button */}
          <div className="mt-5 flex items-center justify-center gap-3">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onPlay}
              className="flex h-12 min-w-[210px] items-center justify-center gap-2 rounded-full bg-white px-8 text-[16px] font-bold tracking-tight text-black shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-colors hover:bg-white/92 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:min-w-[240px]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span className="whitespace-nowrap">{playLabel}</span>
            </motion.button>

            <div ref={menuRef} className="relative">
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => setWatchlistOpen((prev) => !prev)}
                aria-expanded={watchlistOpen}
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
                className={`liquid-glass-ios26-button flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                  hasSavedState ? 'ring-1 ring-[#0A84FF]/70' : ''
                }`}
              >
                {hasSavedState ? (
                  <Check className="h-5 w-5 stroke-[2.5] text-white" aria-hidden="true" />
                ) : (
                  <Plus className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                )}
              </motion.button>

              <AnimatePresence>
                {watchlistOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    role="menu"
                    aria-label={`Watch list and actions for ${resolvedTitle}`}
                    className="liquid-glass-surface absolute top-14 right-0 z-40 w-56 overflow-hidden rounded-2xl py-1.5 text-left shadow-2xl sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        toggleLibrary(anime.id, resolvedTitle);
                        setWatchlistOpen(false);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <span>{inLibrary ? 'In Library' : 'Add to Library'}</span>
                      {inLibrary ? (
                        <Check className="h-4 w-4 text-[#0A84FF]" />
                      ) : (
                        <Plus className="h-4 w-4 opacity-75" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleFavorite(anime.id, resolvedTitle);
                        setWatchlistOpen(false);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <span>{fav ? 'Favorited' : 'Add to Favorites'}</span>
                      <Heart
                        className={`h-4 w-4 ${
                          fav ? 'fill-[#FF2D55] text-[#FF2D55]' : 'opacity-75'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleFollow(anime.id, resolvedTitle);
                        setWatchlistOpen(false);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <span>{following ? 'Following Updates' : 'Follow Updates'}</span>
                      <Bell
                        className={`h-4 w-4 ${
                          following ? 'fill-[#0A84FF] text-[#0A84FF]' : 'opacity-75'
                        }`}
                      />
                    </button>
                    {anime.mediaFormat !== 'MOVIE' && (
                      <button
                        type="button"
                        onClick={() => {
                          toggleEpisodeWatched(
                            anime.id,
                            currentSeasonNumber,
                            firstEpisodeNumber
                          );
                          setWatchlistOpen(false);
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                      >
                        <span>
                          {firstEpisodeWatched
                            ? `Mark E${firstEpisodeNumber} Unwatched`
                            : `Mark E${firstEpisodeNumber} Watched`}
                        </span>
                        <CheckCircle2
                          className={`h-4 w-4 ${
                            firstEpisodeWatched ? 'text-[#0A84FF]' : 'opacity-75'
                          }`}
                        />
                      </button>
                    )}

                    <div className="my-1 border-t border-white/10 pt-1">
                      <p className="px-4 py-1 text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                        Watch Status
                      </p>
                      {STATUS_OPTIONS.map((status) => {
                        const selected = watchStatus === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            onClick={() => {
                              setWatchStatus(anime.id, status, resolvedTitle);
                              setWatchlistOpen(false);
                            }}
                            className={`flex w-full items-center justify-between px-4 py-2 text-xs font-semibold transition-colors hover:bg-white/10 ${
                              selected ? 'text-[#0A84FF]' : 'text-white/90'
                            }`}
                          >
                            <span>{WATCH_STATUS_LABELS[status]}</span>
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </button>
                        );
                      })}
                      {watchStatus && (
                        <button
                          type="button"
                          onClick={() => {
                            setWatchStatus(anime.id, null, resolvedTitle);
                            setWatchlistOpen(false);
                          }}
                          className="mt-1 w-full border-t border-white/10 px-4 py-2 text-left text-xs font-semibold text-red-400 hover:bg-white/10"
                        >
                          Remove from List
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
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
