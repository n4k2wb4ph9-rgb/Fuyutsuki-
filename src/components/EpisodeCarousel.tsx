import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  MoreHorizontal,
  Play,
} from 'lucide-react';
import type { AnimeEntry, EpisodeItem, SeasonData } from '../types/anime';
import type { TitleLanguagePreference } from '../utils/settingsData';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { isUnreleasedStatus } from '../utils/seasonMedia';

export interface EpisodeCarouselProps {
  anime: AnimeEntry;
  sequelChain: AnimeEntry[];
  availableSeasons: SeasonData[];
  currentSeason?: SeasonData;
  activeSeasonNumber: number;
  episodes: EpisodeItem[];
  activeEpisodeNumber?: number;
  seasonMenuOpen: boolean;
  onToggleSeasonMenu: () => void;
  onSelectSeason: (season: SeasonData) => void;
  getSeasonDisplayTitle: (season: SeasonData) => string;
  titleLanguage: TitleLanguagePreference;
  fallbackPosterUrl?: string;
  isEpisodeWatched: (episodeNumber: number) => boolean;
  onToggleEpisodeWatched: (episodeNumber: number) => void;
  onPlayEpisode: (episodeNumber: number) => void;
  isMovie?: boolean;
  loading?: boolean;
}

function formatAirDate(raw?: string): string | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return raw;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

interface EpisodeThumbnailProps {
  primarySrc?: string;
  fallbackPosterUrl?: string;
  alt: string;
}

function EpisodeThumbnail({ primarySrc, fallbackPosterUrl, alt }: EpisodeThumbnailProps) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  const showPrimary = Boolean(
    primarySrc && primarySrc !== fallbackPosterUrl && !primaryFailed
  );
  const showBlurredPoster = Boolean(!showPrimary && fallbackPosterUrl && !posterFailed);

  if (showPrimary) {
    return (
      <img
        src={primarySrc}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setPrimaryFailed(true)}
        className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
      />
    );
  }

  if (showBlurredPoster) {
    return (
      <img
        src={fallbackPosterUrl}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setPosterFailed(true)}
        className="absolute inset-0 h-full w-full scale-110 object-cover object-[50%_25%] blur-lg brightness-[0.55]"
      />
    );
  }

  return (
    <div
      aria-label={alt}
      className="absolute inset-0 bg-gradient-to-br from-zinc-800 via-zinc-900 to-black"
    />
  );
}

export function EpisodeCarousel({
  anime,
  sequelChain,
  availableSeasons,
  currentSeason,
  activeSeasonNumber,
  episodes,
  activeEpisodeNumber,
  seasonMenuOpen,
  onToggleSeasonMenu,
  onSelectSeason,
  getSeasonDisplayTitle,
  titleLanguage,
  fallbackPosterUrl,
  isEpisodeWatched,
  onToggleEpisodeWatched,
  onPlayEpisode,
  isMovie = false,
  loading = false,
}: EpisodeCarouselProps) {
  const [openMenuEpisode, setOpenMenuEpisode] = useState<number | null>(null);
  const seasonScrollRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startY: number; startScrollTop: number } | null>(null);
  const [isDraggingThumb, setIsDraggingThumb] = useState(false);
  const [scrollMetrics, setScrollMetrics] = useState({
    canScroll: false,
    canScrollUp: false,
    canScrollDown: false,
    thumbHeight: 36,
    thumbTop: 0,
  });
  const shouldReduceMotion = useReducedMotion();

  const updateScrollMetrics = useCallback(() => {
    const el = seasonScrollRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    if (maxScroll <= 2) {
      setScrollMetrics({
        canScroll: false,
        canScrollUp: false,
        canScrollDown: false,
        thumbHeight: 0,
        thumbTop: 0,
      });
      return;
    }
    const trackHeight = trackRef.current?.clientHeight || Math.max(40, clientHeight - 20);
    const rawThumb = (clientHeight / scrollHeight) * trackHeight;
    const thumbHeight = Math.min(trackHeight, Math.max(32, Math.round(rawThumb)));
    const maxThumbTop = Math.max(0, trackHeight - thumbHeight);
    const thumbTop = maxScroll > 0 ? (scrollTop / maxScroll) * maxThumbTop : 0;

    setScrollMetrics({
      canScroll: true,
      canScrollUp: scrollTop > 4,
      canScrollDown: scrollTop < maxScroll - 4,
      thumbHeight,
      thumbTop,
    });
  }, []);

  useEffect(() => {
    if (!seasonMenuOpen) return;
    const el = seasonScrollRef.current;
    if (!el) return;
    const activeItem = el.querySelector<HTMLElement>('[aria-checked="true"]');
    if (activeItem) {
      const targetTop = Math.max(0, activeItem.offsetTop - el.clientHeight / 2 + activeItem.offsetHeight / 2);
      el.scrollTop = targetTop;
    }
    const raf = window.requestAnimationFrame(updateScrollMetrics);
    const ro = new ResizeObserver(() => updateScrollMetrics());
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [seasonMenuOpen, availableSeasons.length, updateScrollMetrics]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = seasonScrollRef.current;
    const track = trackRef.current;
    if (!el || !track) return;
    const rect = track.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxThumbTop = Math.max(1, rect.height - scrollMetrics.thumbHeight);
    const ratio = Math.min(1, Math.max(0, (clickY - scrollMetrics.thumbHeight / 2) / maxThumbTop));
    el.scrollTop = ratio * maxScroll;
  };

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = seasonScrollRef.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = { startY: e.clientY, startScrollTop: el.scrollTop };
    setIsDraggingThumb(true);
  };

  const handleThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const el = seasonScrollRef.current;
    const track = trackRef.current;
    if (!drag || !el || !track) return;
    const deltaY = e.clientY - drag.startY;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxThumbTop = Math.max(1, track.clientHeight - scrollMetrics.thumbHeight);
    el.scrollTop = drag.startScrollTop + (deltaY / maxThumbTop) * maxScroll;
  };

  const handleThumbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
    setIsDraggingThumb(false);
  };

  if (!loading && episodes.length === 0 && availableSeasons.length <= 1) return null;

  const resolvedActiveEpisode = activeEpisodeNumber ?? episodes[0]?.number;

  return (
    <section aria-label={isMovie ? 'Movie' : 'Episodes'} className="mt-4 text-left">
      {isMovie ? (
        <h2 className="mb-3.5 text-xl font-bold tracking-tight text-white">
          Movie
        </h2>
      ) : (
        <div data-detail-menu className="relative inline-block">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onToggleSeasonMenu}
            aria-expanded={seasonMenuOpen}
            className="mb-3.5 inline-flex items-center gap-1.5 rounded-lg border border-transparent py-1 pr-1 text-xl font-bold tracking-tight text-white transition-colors hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span>{currentSeason?.label || 'Season 1'}</span>
            <ChevronsUpDown className="h-4 w-4 text-gray-400" aria-hidden="true" />
          </motion.button>

        <AnimatePresence>
          {seasonMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.14 }}
              role="menu"
              aria-label="Select season"
              className="absolute top-10 left-0 z-30 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/15 bg-[#0A0A0A] shadow-2xl"
            >
              {/* Soft top fade when scrolled down */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 right-0 left-0 z-10 h-6 bg-gradient-to-b from-black/60 to-transparent transition-opacity duration-150 ${
                  scrollMetrics.canScrollUp ? 'opacity-100' : 'opacity-0'
                }`}
              />

              <div
                ref={seasonScrollRef}
                onScroll={updateScrollMetrics}
                data-season-menu-scroll
                className={`scrollbar-hidden max-h-[min(56vh,360px)] overflow-y-auto overscroll-contain py-1.5 ${
                  scrollMetrics.canScroll ? 'pr-4' : ''
                }`}
              >
                {availableSeasons.map((season) => {
                  const isSelected =
                    season.seasonNumber === currentSeason?.seasonNumber;
                  const seasonAnime =
                    sequelChain.find(
                      (entry) => entry.id === (season.animeId || season.id)
                    ) || anime;
                  const seasonDisplayTitle = getSeasonDisplayTitle(season);
                  const seasonUnreleased = Boolean(
                    isUnreleasedStatus(season.status) ||
                    isUnreleasedStatus(seasonAnime.status) ||
                    seasonAnime.isUpcoming
                  );
                  const epCount = seasonUnreleased
                    ? (season.episodeCount && season.episodeCount > 0 ? season.episodeCount : 0)
                    : (season.episodeCount ?? (season.episodes?.length || 0));
                  const subParts: string[] = [];
                  const seriesSubtitle =
                    seasonDisplayTitle ||
                    getAnimeDisplayTitle(seasonAnime, titleLanguage) ||
                    season.title ||
                    '';
                  if (seriesSubtitle) subParts.push(seriesSubtitle);
                  if (epCount > 0) {
                    subParts.push(`${epCount} ${epCount === 1 ? 'Episode' : 'Episodes'}`);
                  } else if (seasonUnreleased) {
                    subParts.push('Coming Soon');
                  }
                  const subtitleLine = subParts.join(' · ');

                  return (
                    <button
                      key={`${season.seasonNumber}-${season.id || season.animeId || season.label}`}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setOpenMenuEpisode(null);
                        onSelectSeason(season);
                      }}
                      className={`flex w-full items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-left last:border-b-0 transition-colors ${
                        isSelected
                          ? 'bg-white/10 text-white'
                          : 'bg-[#0A0A0A] text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-white">
                          {season.label || `Season ${season.seasonNumber}`}
                        </span>
                        {subtitleLine && (
                          <span className="mt-0.5 block truncate text-xs text-gray-400 tabular-nums">
                            {subtitleLine}
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-white stroke-[2.5]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Persistent interactive Liquid Glass scrollbar overlay */}
              {scrollMetrics.canScroll && (
                <div
                  ref={trackRef}
                  role="scrollbar"
                  aria-label="Scroll seasons"
                  aria-orientation="vertical"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(
                    ((seasonScrollRef.current?.scrollTop ?? 0) /
                      Math.max(
                        1,
                        (seasonScrollRef.current?.scrollHeight ?? 1) -
                          (seasonScrollRef.current?.clientHeight ?? 1)
                      )) *
                      100
                  )}
                  onPointerDown={handleTrackPointerDown}
                  data-liquid-glass-scrollbar
                  className="liquid-glass-scrollbar-track absolute top-2.5 right-1.5 bottom-2.5 z-20 w-[7px] cursor-pointer touch-none rounded-full"
                >
                  <div
                    onPointerDown={handleThumbPointerDown}
                    onPointerMove={handleThumbPointerMove}
                    onPointerUp={handleThumbPointerUp}
                    onPointerCancel={handleThumbPointerUp}
                    data-dragging={isDraggingThumb ? 'true' : 'false'}
                    style={{
                      height: `${scrollMetrics.thumbHeight}px`,
                      transform: `translateY(${scrollMetrics.thumbTop}px)`,
                    }}
                    className="liquid-glass-scrollbar-thumb absolute inset-x-[-1px] top-0 cursor-grab rounded-full transition-opacity duration-150 active:cursor-grabbing"
                  />
                </div>
              )}

              {/* Soft bottom fade hinting more seasons/arcs below */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute right-0 bottom-0 left-0 z-10 h-7 bg-gradient-to-t from-black/65 to-transparent transition-opacity duration-150 ${
                  scrollMetrics.canScrollDown ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </motion.div>
          )}
        </AnimatePresence>
        </div>
      )}

      <div className="scrollbar-hidden -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1.5 pb-2.5 sm:-mx-8 sm:scroll-px-8 sm:px-8">
        {loading
          ? Array.from({ length: isMovie ? 1 : 3 }).map((_, idx) => (
              <div
                key={`ep-skeleton-${idx}`}
                aria-hidden="true"
                className="relative aspect-video w-[80vw] max-w-[320px] shrink-0 snap-start overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-inset ring-white/10 sm:w-[300px]"
              >
                <div className="h-full w-full animate-pulse bg-gradient-to-t from-black/80 via-white/[0.04] to-transparent" />
              </div>
            ))
          : episodes.length === 0
          ? (
              <div className="w-full rounded-xl border border-white/10 bg-[#0A0A0A] px-4 py-5 text-sm font-medium text-gray-400">
                Episodes have not aired yet.
              </div>
            )
          : episodes.map((ep, index) => {
          const watched = isEpisodeWatched(ep.number);
          const isCurrent = ep.number === resolvedActiveEpisode;
          const menuOpen = openMenuEpisode === ep.number;
          const cardImage = ep.imageUrl || fallbackPosterUrl;
          const airDateLabel = formatAirDate(ep.airDate);
          const ratingPercent =
            typeof ep.voteAverage === 'number' && ep.voteAverage > 0
              ? Math.round(ep.voteAverage * 10)
              : null;

          return (
            <motion.div
              key={`${activeSeasonNumber}-${ep.number}`}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: shouldReduceMotion ? 0 : Math.min(index * 0.04, 0.28),
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative w-[80vw] max-w-[320px] shrink-0 snap-start sm:w-[300px]"
            >
              <div className="group relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                <EpisodeThumbnail
                  primarySrc={cardImage}
                  fallbackPosterUrl={fallbackPosterUrl}
                  alt={isMovie ? ep.title : `Episode ${ep.number}: ${ep.title}`}
                />

                {/* Smooth dark gradient scrim from bottom to top */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/65 via-55% to-black/10" />

                {/* Crisp inset card border painted above image & scrim so it never clips */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-20 rounded-xl transition-shadow ${
                    !isMovie && isCurrent
                      ? 'ring-2 ring-inset ring-white/90'
                      : 'ring-1 ring-inset ring-white/12'
                  }`}
                />

                {/* Main card play button */}
                <button
                  type="button"
                  onClick={() => onPlayEpisode(ep.number)}
                  aria-label={isMovie ? `Play ${ep.title}` : `Play Episode ${ep.number}: ${ep.title}`}
                  className="absolute inset-0 z-10 flex flex-col justify-end p-3.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/80"
                >
                  {watched && (
                    <span className="mb-auto inline-flex w-fit items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      Watched
                    </span>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[11px] font-semibold tracking-wider text-white/70 uppercase">
                        {isMovie ? 'Movie' : `Episode ${ep.number}`}
                      </p>
                      {airDateLabel && (
                        <span className="truncate text-[10px] font-medium text-white/55">
                          {airDateLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-0.5 truncate text-base font-bold tracking-tight text-white">
                      {ep.title}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-white/70">
                      {ep.description}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between pr-9">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] bg-white text-black">
                            <ArrowUpRight className="h-3 w-3 stroke-[2.6]" aria-hidden="true" />
                          </span>
                          <span className="tabular-nums">{ep.duration}</span>
                        </span>
                        {ratingPercent !== null && (
                          <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/85 tabular-nums backdrop-blur-sm">
                            {ratingPercent}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>

                {/* Options menu trigger */}
                <button
                  type="button"
                  data-detail-menu
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuEpisode(menuOpen ? null : ep.number);
                  }}
                  aria-label={isMovie ? 'Movie options' : `Episode ${ep.number} options`}
                  aria-expanded={menuOpen}
                  className="absolute right-2.5 bottom-2 z-20 flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white/80"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    data-detail-menu
                    role="menu"
                    className="liquid-glass-surface absolute right-2 bottom-11 z-30 w-44 overflow-hidden rounded-xl py-1 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleEpisodeWatched(ep.number);
                        setOpenMenuEpisode(null);
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                      <span>{watched ? 'Mark as Unwatched' : 'Mark as Watched'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuEpisode(null);
                        onPlayEpisode(ep.number);
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>{isMovie ? 'Play Movie' : `Play Episode ${ep.number}`}</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
