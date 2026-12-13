import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion';
import {
  Play,
  Plus,
  Check,
  Heart,
  Bell,
} from 'lucide-react';
import type { AnimeEntry } from '../data/mockData';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from './ArtworkDisplay';
import { AmbientColorBackdrop } from './AmbientColorBackdrop';
import { HeroTitle } from './HeroTitle';
import { WATCH_STATUS_LABELS, type WatchStatus } from '../utils/catalog';
import { splitDetailTitle } from '../utils/detailFormatters';
import { formatHomeHeroMeta } from '../utils/homeCarousels';

const STATUS_OPTIONS: WatchStatus[] = [
  'watching',
  'planToWatch',
  'completed',
  'paused',
  'dropped',
];

interface HomeHeroSectionProps {
  heroItems: AnimeEntry[];
  safeHeroIndex: number;
  activeAnime?: AnimeEntry;
  effectiveHeroBackdropUrl?: string;
  effectiveHeroLogoUrl: string;
  aioHeroResolved: boolean;
  isLoadingTrending: boolean;
  onSelectIndex: (index: number) => void;
  onSwipe: (direction: 'next' | 'prev') => void;
  onPauseChange: (paused: boolean) => void;
  onLogoError: () => void;
  onRetryCatalog: () => void;
}

export function HomeHeroSection({
  heroItems,
  safeHeroIndex,
  activeAnime,
  effectiveHeroBackdropUrl,
  effectiveHeroLogoUrl,
  aioHeroResolved,
  isLoadingTrending,
  onSelectIndex,
  onSwipe,
  onPauseChange,
  onLogoError,
  onRetryCatalog,
}: HomeHeroSectionProps) {
  const navigate = useNavigate();
  const {
    userProfile,
    settings,
    setProfileOpen,
    openPlayer,
    isInLibrary,
    toggleLibrary,
    isFavorite,
    toggleFavorite,
    isFollowing,
    toggleFollow,
    getWatchStatus,
    setWatchStatus,
  } = useAppState();

  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const bgParallaxY = useTransform(scrollY, [0, 700], [0, shouldReduceMotion ? 0 : 210]);
  const bgParallaxScale = useTransform(
    scrollY,
    [0, 700],
    [1, shouldReduceMotion ? 1 : 1.08]
  );
  const bgParallaxOpacity = useTransform(
    scrollY,
    [0, 640],
    [1, shouldReduceMotion ? 1 : 0.45]
  );

  useEffect(() => {
    setWatchlistOpen(false);
  }, [activeAnime?.id]);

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

  const handleHeroDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    onPauseChange(false);
    if (info.offset.x < -60 || info.velocity.x < -400) {
      onSwipe('next');
    } else if (info.offset.x > 60 || info.velocity.x > 400) {
      onSwipe('prev');
    }
  };

  const heroMeta = activeAnime
    ? formatHomeHeroMeta(activeAnime)
    : { genreLine: 'Series · Anime', ratingLabel: 'TV-14' };
  const splitTitle = activeAnime
    ? splitDetailTitle(activeAnime.title, activeAnime.subtitle, activeAnime.mediaFormat)
    : { mainTitle: '', subtitle: undefined };

  const inLibrary = activeAnime ? isInLibrary(activeAnime.id) : false;
  const fav = activeAnime ? isFavorite(activeAnime.id) : false;
  const following = activeAnime ? isFollowing(activeAnime.id) : false;
  const watchStatus = activeAnime ? getWatchStatus(activeAnime.id) : undefined;
  const hasSavedState = inLibrary || Boolean(watchStatus);

  return (
    <section aria-label="Featured Showcase" className="relative isolate w-full bg-black">
      <h1 className="sr-only">Home</h1>

      {/* Ambient color extends beyond the hero and feathers into the next shelf. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[810px] sm:h-[850px] lg:h-[900px]"
        style={{
          maskImage:
            'linear-gradient(to bottom, #000 0%, #000 69%, rgba(0,0,0,0.88) 78%, rgba(0,0,0,0.52) 89%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, #000 0%, #000 69%, rgba(0,0,0,0.88) 78%, rgba(0,0,0,0.52) 89%, transparent 100%)',
        }}
      >
        <AmbientColorBackdrop
          imageUrl={effectiveHeroBackdropUrl}
          intensity={settings.ambientColorIntensity}
          enabled={settings.dynamicAmbientColors}
          className="h-full"
          testId="home-artwork-ambient"
        />
      </div>

      {/* Softly dissolve the hero into the black shelf surface; blur the artwork, not the controls. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[8] h-52"
        style={{
          background: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.42) 42%, #000 100%)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          maskImage: 'linear-gradient(to bottom, transparent 0%, #000 36%, #000 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 36%, #000 100%)',
        }}
      />

      {/* Floating Top-Right Profile Control (paired cleanly with AppSidebar top-left button) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 mx-auto flex max-w-7xl items-center justify-end px-4 pt-4 sm:px-8 sm:pt-5">
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setProfileOpen(true)}
          aria-label={`Open ${userProfile.name} profile`}
          className="pointer-events-auto liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold tracking-tight text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          {userProfile.name.slice(0, 2).toUpperCase()}
        </motion.button>
      </div>

      <div className="relative min-h-[590px] w-full overflow-hidden bg-black sm:min-h-[640px] lg:min-h-[680px]">
        {activeAnime ? (
          <>
            {/* Scroll-Parallax Edge-to-Edge Hero Key Artwork */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <motion.div
                data-testid="home-hero-parallax"
                style={{
                  y: bgParallaxY,
                  scale: bgParallaxScale,
                  opacity: bgParallaxOpacity,
                  willChange: 'transform, opacity',
                }}
                className="pointer-events-auto absolute inset-x-0 -top-6 bottom-0 origin-center"
              >
                <AnimatePresence mode="sync">
                  <motion.div
                    key={activeAnime.id}
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.18}
                    onDragStart={() => onPauseChange(true)}
                    onDragEnd={handleHeroDragEnd}
                    onClick={() =>
                      navigate(`/anime/${activeAnime.id}`, {
                        state: { anime: activeAnime },
                      })
                    }
                    className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y"
                    style={{ touchAction: 'pan-y' }}
                  >
                    {/* Mobile portrait key art (1-to-1 with Apple TV iOS vertical framing) */}
                    <div className="h-full w-full sm:hidden">
                      <ArtworkDisplay
                        imageUrl={activeAnime.posterUrl || effectiveHeroBackdropUrl}
                        alt={activeAnime.title}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>

                    {/* Desktop & tablet widescreen framing */}
                    <div className="hidden h-full w-full sm:block">
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt={activeAnime.title}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        className="h-full w-full object-cover object-[50%_22%]"
                      />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* Top safe-area scrim + progressive in-depth optical blur & fade to black */}
              <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 via-black/10 to-transparent" />
              <div className="apple-tv-in-depth-blur absolute inset-x-0 bottom-0 h-[50%]" />
              <div className="apple-tv-in-depth-scrim absolute inset-0" />
            </div>

            {/* Centered Apple TV Hero Content Stack */}
            <div className="pointer-events-none relative z-10 mx-auto flex min-h-[590px] max-w-2xl flex-col items-center justify-end px-5 pt-72 pb-6 text-center sm:min-h-[640px] sm:px-8 sm:pb-8 lg:min-h-[680px]">
              <motion.div
                key={activeAnime.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="flex w-full flex-col items-center text-center"
              >
                {/* Centered Transparent Logo / Clean Display Title */}
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/anime/${activeAnime.id}`, {
                      state: { anime: activeAnime },
                    })
                  }
                  aria-label={`Open ${activeAnime.title}`}
                  className="pointer-events-auto flex w-full flex-col items-center focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  {effectiveHeroLogoUrl ? (
                    <HeroTitle
                      title={splitTitle.mainTitle}
                      logoUrl={effectiveHeroLogoUrl}
                      loading={!aioHeroResolved}
                      align="center"
                      maxHeightClassName="max-h-[92px] sm:max-h-[120px]"
                      onLogoError={onLogoError}
                    />
                  ) : (
                    <div className="flex flex-col items-center text-center">
                      <span className="font-display-cinematic block max-w-xl text-balance text-4xl leading-[1.02] font-semibold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.88)] sm:text-5xl md:text-6xl">
                        {splitTitle.mainTitle}
                      </span>
                      {splitTitle.subtitle && (
                        <span className="font-display-cinematic mt-1 block text-sm font-semibold tracking-[0.18em] text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] sm:text-base">
                          {splitTitle.subtitle}
                        </span>
                      )}
                    </div>
                  )}
                </button>

                {/* Clean Metadata Row + Rating Box (no Crunchyroll circle) */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-[14px] font-semibold tracking-tight text-white/95 sm:text-[15px]">
                  <span>{heroMeta.genreLine}</span>
                  <span className="inline-flex items-center rounded-[4px] border border-white/45 px-1.5 py-[1px] text-[10px] leading-tight font-bold tracking-wider text-white/90 uppercase">
                    {heroMeta.ratingLabel}
                  </span>
                </div>

                {/* Primary Play Pill + Single Circular Watchlist (+) Button */}
                <div className="pointer-events-auto mt-5 flex items-center justify-center gap-3">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => openPlayer(activeAnime.id, 1, 1)}
                    className="flex h-12 min-w-[186px] items-center justify-center gap-2 rounded-full bg-white px-8 text-[16px] font-bold tracking-tight text-black shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-colors hover:bg-white/92 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:min-w-[214px]"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Play</span>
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
                          ? `Manage ${activeAnime.title} in Watch List`
                          : `Add ${activeAnime.title} to Watch List`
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
                          aria-label={`Watch list options for ${activeAnime.title}`}
                          className="liquid-glass-surface absolute bottom-14 right-0 z-40 w-56 overflow-hidden rounded-2xl py-1.5 text-left shadow-2xl sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              toggleLibrary(activeAnime.id, activeAnime.title);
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
                              toggleFavorite(activeAnime.id, activeAnime.title);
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
                              toggleFollow(activeAnime.id, activeAnime.title);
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
                                    setWatchStatus(activeAnime.id, status, activeAnime.title);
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
                                  setWatchStatus(activeAnime.id, null, activeAnime.title);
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
              </motion.div>

              {/* Interactive Pill Pagination Dots */}
              <div
                className="pointer-events-auto mt-6 flex items-center justify-center gap-2"
                role="tablist"
                aria-label="Featured slides"
              >
                {heroItems.map((item, idx) => {
                  const isCurrent = idx === safeHeroIndex;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Show slide ${idx + 1}: ${item.title}`}
                      onClick={() => onSelectIndex(idx)}
                      whileTap={{ scale: 0.95 }}
                      animate={{
                        width: isCurrent ? 22 : 7,
                        backgroundColor: isCurrent
                          ? 'rgba(255, 255, 255, 1)'
                          : 'rgba(255, 255, 255, 0.35)',
                      }}
                      transition={{
                        type: 'spring',
                        stiffness: 380,
                        damping: 28,
                      }}
                      className="h-[7px] rounded-full"
                    />
                  );
                })}
              </div>
            </div>
          </>
        ) : isLoadingTrending ? (
          <div className="h-[590px] w-full animate-pulse bg-[#1C1C1E] sm:h-[640px]" />
        ) : (
          <div className="flex h-[590px] w-full flex-col items-center justify-center gap-4 px-6 text-center text-white sm:h-[640px]">
            <h2 className="text-2xl font-bold tracking-tight">
              Unable to load featured anime
            </h2>
            <p className="max-w-md text-sm text-gray-400">
              Check your connection or retry loading the live AniList catalog.
            </p>
            <button
              type="button"
              onClick={onRetryCatalog}
              className="rounded-full bg-[#0A84FF] px-6 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
            >
              Retry Catalog
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
