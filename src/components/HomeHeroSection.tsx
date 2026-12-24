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
import type { AnimeEntry } from '../types/anime';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from './ArtworkDisplay';
import { HeroTitle } from './HeroTitle';
import { WATCH_STATUS_LABELS, type WatchStatus } from '../utils/catalog';
import { splitDetailTitle } from '../utils/detailFormatters';
import { formatHomeHeroMeta } from '../utils/homeCarousels';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { buildLogoCrossfadeKey } from '../services/artworkResolver';
import { useLongPress } from '../hooks/useLongPress';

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
  logoAspectRatio?: number;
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
  logoAspectRatio,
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
    isAuthenticated,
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
    settings,
    openCollectibleCard,
    anyModalOpen,
  } = useAppState();

  const heroLongPress = useLongPress({
    disabled: anyModalOpen || !activeAnime,
    onLongPress: (el) => {
      if (activeAnime) openCollectibleCard(activeAnime, el);
    },
  });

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
  const displayTitle = activeAnime
    ? getAnimeDisplayTitle(activeAnime, settings.titleLanguage)
    : '';
  const splitTitle = activeAnime
    ? splitDetailTitle(displayTitle, activeAnime.subtitle, activeAnime.mediaFormat)
    : { mainTitle: '', subtitle: undefined };

  const inLibrary = activeAnime ? isInLibrary(activeAnime.id) : false;
  const fav = activeAnime ? isFavorite(activeAnime.id) : false;
  const following = activeAnime ? isFollowing(activeAnime.id) : false;
  const watchStatus = activeAnime ? getWatchStatus(activeAnime.id) : undefined;
  const hasSavedState = inLibrary || Boolean(watchStatus);

  return (
    <section aria-label="Featured Showcase" className="relative isolate w-full">
      <h1 className="sr-only">Home</h1>

      <div className="relative min-h-[590px] w-full overflow-hidden bg-black sm:min-h-[640px] lg:min-h-[680px]">
        {activeAnime ? (
          <>
            {/* Scroll-Parallax Edge-to-Edge Hero Key Artwork */}
            <div aria-hidden="true" className="apple-tv-hero-photo-fade pointer-events-none absolute inset-0 overflow-hidden">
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
                    onDragStart={() => {
                      heroLongPress.cancel();
                      onPauseChange(true);
                    }}
                    onDragEnd={handleHeroDragEnd}
                    onPointerDown={heroLongPress.bind.onPointerDown}
                    onPointerMove={heroLongPress.bind.onPointerMove}
                    onPointerUp={heroLongPress.bind.onPointerUp}
                    onPointerCancel={heroLongPress.bind.onPointerCancel}
                    onTouchCancel={heroLongPress.bind.onTouchCancel}
                    onContextMenu={heroLongPress.bind.onContextMenu}
                    onClickCapture={heroLongPress.bind.onClickCapture}
                    onClick={() => {
                      if (heroLongPress.shouldSuppressClick()) return;
                      navigate(`/anime/${activeAnime.id}`, {
                        state: { anime: activeAnime },
                      });
                    }}
                    className="no-cover-callout absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y"
                    style={{
                      touchAction: 'pan-y',
                      WebkitTouchCallout: 'none',
                      WebkitUserSelect: 'none',
                      userSelect: 'none',
                    }}
                  >
                    {/* Hero backdrop: ambient blur fill + sharper foreground (avoids zoomed low-res poster) */}
                    <div className="relative h-full w-full overflow-hidden">
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt=""
                        anime={activeAnime}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        strictWideArtwork
                        className="absolute inset-0 h-full w-full scale-110 object-cover object-top opacity-55 blur-2xl"
                      />
                      <ArtworkDisplay
                        imageUrl={effectiveHeroBackdropUrl}
                        alt={displayTitle}
                        anime={activeAnime}
                        artTheme={activeAnime.artTheme}
                        variant="hero"
                        strictWideArtwork
                        className="relative h-full w-full object-cover object-top sm:object-[50%_18%]"
                      />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* Top safe-area scrim + progressive in-depth optical blur & fade to black */}
              <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 via-black/10 to-transparent" />
              <div className="apple-tv-in-depth-blur absolute inset-x-0 bottom-0 h-[50%]" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] bg-gradient-to-t from-black via-black/75 to-transparent" />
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
                  aria-label={`Open ${displayTitle}`}
                  className="pointer-events-auto flex w-full flex-col items-center focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  {effectiveHeroLogoUrl ? (
                    <HeroTitle
                      key={buildLogoCrossfadeKey(activeAnime.id, 1, effectiveHeroLogoUrl)}
                      title={splitTitle.mainTitle}
                      logoUrl={effectiveHeroLogoUrl}
                      logoAspectRatio={logoAspectRatio}
                      mediaFormat={activeAnime.mediaFormat || activeAnime.rawFormat}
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
                          ? `Manage ${displayTitle} in Watch List`
                          : `Add ${displayTitle} to Watch List`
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
                          aria-label={`Watch list options for ${displayTitle}`}
                          className="liquid-glass-surface absolute bottom-14 right-0 z-40 w-56 overflow-hidden rounded-2xl py-1.5 text-left shadow-2xl sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              toggleLibrary(activeAnime.id, displayTitle);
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
                              toggleFavorite(activeAnime.id, displayTitle);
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
                              toggleFollow(activeAnime.id, displayTitle);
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
                                    setWatchStatus(activeAnime.id, status, displayTitle);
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
                                  setWatchStatus(activeAnime.id, null, displayTitle);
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
                      aria-label={`Show slide ${idx + 1}: ${getAnimeDisplayTitle(item, settings.titleLanguage)}`}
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
              className="min-h-[44px] rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black transition hover:bg-neutral-200 active:scale-[0.98]"
            >
              Retry Catalog
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
