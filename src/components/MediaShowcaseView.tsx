import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import {
  Bookmark,
  Check,
  ChevronLeft,
  Home,
  Info,
  MoreVertical,
  Play,
  Plus,
  Search,
  TvMinimalPlay,
} from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { useAppState } from '../context/AppStateContext';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import { getNextHeroIndex } from '../utils/catalog';
import {
  buildMediaShowcaseModel,
  formatMediaHeroMetaParts,
  formatMediaPrimaryCtaLabel,
  getMediaCardBadge,
  MEDIA_FILTER_GENRES,
  type MediaShowcaseMode,
} from '../utils/browseMediaData';
import { ArtworkDisplay } from './ArtworkDisplay';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { HeroTitle } from './HeroTitle';
import { useAnimeTitleLogo } from '../hooks/useAnimeTitleLogo';

interface MediaShowcaseViewProps {
  mode: MediaShowcaseMode;
  primaryPool: AnimeEntry[];
  isLoading: boolean;
  onRetry?: () => void;
}

function PosterCardWithMenu({
  anime,
  badgeLabel,
  rank,
  menuKey,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
}: {
  anime: AnimeEntry;
  badgeLabel?: string;
  rank?: number;
  menuKey: string;
  isMenuOpen: boolean;
  onToggleMenu: (key: string) => void;
  onCloseMenu: () => void;
}) {
  const navigate = useNavigate();
  const { openPlayer, toggleLibrary, isInLibrary, settings } = useAppState();
  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const saved = isInLibrary(anime.id);

  return (
    <div
      className={`relative shrink-0 ${
        typeof rank === 'number' ? 'flex items-end' : 'w-[126px] sm:w-[150px]'
      }`}
    >
      {typeof rank === 'number' && (
        <span
          aria-hidden="true"
          className={`hbomax-top10-metallic relative z-0 select-none pb-0.5 leading-[0.72] tracking-tighter tabular-nums ${
            rank >= 10
              ? '-mr-5 text-[68px] sm:text-[80px]'
              : '-mr-3.5 text-[78px] sm:text-[92px]'
          }`}
        >
          {rank}
        </span>
      )}

      <div
        className={`group relative z-10 aspect-[2/3] overflow-hidden rounded-[4px] bg-[#141416] ${
          typeof rank === 'number' ? 'w-[132px] sm:w-[154px]' : 'w-full'
        }`}
      >
        <Link
          to={`/anime/${anime.id}`}
          state={{ anime }}
          aria-label={typeof rank === 'number' ? `#${rank} ${displayTitle}` : displayTitle}
          className="block h-full w-full focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ArtworkDisplay
            imageUrl={anime.posterUrl || anime.heroUrl}
            alt={displayTitle}
            title={anime.posterUrl || anime.heroUrl ? undefined : displayTitle}
            anime={anime}
            artTheme={anime.artTheme}
            variant="poster"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 h-14 w-14 bg-[radial-gradient(circle_at_top_right,rgba(0,0,0,0.68),transparent_72%)]"
          />
        </Link>

        {badgeLabel && (
          <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-[2px] bg-white/92 px-1.5 py-[2px] text-[10px] leading-tight font-bold tracking-tight text-black shadow">
            {badgeLabel}
          </span>
        )}

        <div data-media-card-menu className="absolute top-1 right-1 z-20">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleMenu(menuKey);
            }}
            aria-label={`More options for ${displayTitle}`}
            aria-expanded={isMenuOpen}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/95 transition-colors hover:bg-black/45 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <MoreVertical className="h-4 w-4 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]" aria-hidden="true" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            data-media-card-menu
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            role="menu"
            className="liquid-glass-surface absolute top-10 right-1 z-50 w-48 overflow-hidden rounded-2xl p-1.5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                onCloseMenu();
                openPlayer(anime.id, 1, 1);
              }}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Watch Now</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseMenu();
                navigate(`/anime/${anime.id}`, { state: { anime } });
              }}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Details</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseMenu();
                toggleLibrary(anime.id, displayTitle);
              }}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
            >
              {saved ? (
                <Check className="h-3.5 w-3.5 text-[#0A84FF]" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{saved ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function MediaShowcaseView({
  mode,
  primaryPool,
  isLoading,
  onRetry,
}: MediaShowcaseViewProps) {
  const navigate = useNavigate();
  const {
    trendingAnime,
    watchHistory,
    openPlayer,
    toggleLibrary,
    isInLibrary,
    isAuthenticated,
    requestAuth,
    settings,
  } = useAppState();

  const [selectedGenre, setSelectedGenre] = useState<string>('Featured');
  const [heroIndex, setHeroIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [aioHeroMeta, setAioHeroMeta] = useState<AioMetaData | null>(null);
  const [aioHeroResolved, setAioHeroResolved] = useState(false);
  const [aioHeroLogoFailed, setAioHeroLogoFailed] = useState(false);
  const [tmdbHeroLogoFailed, setTmdbHeroLogoFailed] = useState(false);

  const showcase = useMemo(
    () =>
      buildMediaShowcaseModel({
        mode,
        primaryPool,
        trendingFallback: trendingAnime,
        selectedGenre,
      }),
    [mode, primaryPool, trendingAnime, selectedGenre]
  );

  const safeHeroIndex =
    showcase.heroSlides.length > 0 ? heroIndex % showcase.heroSlides.length : 0;
  const activeHero = showcase.heroSlides[safeHeroIndex];
  const tmdbHeroLogo = useAnimeTitleLogo(activeHero);
  const activeHeroDisplayTitle = activeHero
    ? getAnimeDisplayTitle(activeHero, settings.titleLanguage)
    : '';

  useEffect(() => {
    setHeroIndex(0);
  }, [selectedGenre, mode]);

  useEffect(() => {
    if (!openMenuKey) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-media-card-menu]')) return;
      setOpenMenuKey(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuKey]);

  useEffect(() => {
    if (showcase.heroSlides.length <= 1 || isHeroPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % showcase.heroSlides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [showcase.heroSlides.length, isHeroPaused, safeHeroIndex]);

  useEffect(() => {
    if (!activeHero?.id) {
      setAioHeroMeta(null);
      setAioHeroResolved(true);
      return;
    }
    const controller = new AbortController();
    setAioHeroMeta(null);
    setAioHeroResolved(false);
    setAioHeroLogoFailed(false);
    setTmdbHeroLogoFailed(false);

    fetchAioMeta(activeHero.id, {
      title: activeHero.title,
      type: mode === 'movies' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioHeroMeta(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioHeroMeta(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAioHeroResolved(true);
      });

    return () => controller.abort();
  }, [activeHero?.id, activeHero?.title, mode]);

  const activeHistoryRecord = useMemo(() => {
    if (!activeHero?.id) return undefined;
    return watchHistory.find((rec) => rec.animeId === activeHero.id);
  }, [activeHero?.id, watchHistory]);

  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const posterUrl = activeHero?.posterUrl || aioHeroMeta?.poster || '';
  const aioLogoUrl = aioLogo && aioLogo !== posterUrl ? aioLogo : '';
  const effectiveLogoUrl =
    (!tmdbHeroLogoFailed && tmdbHeroLogo) || aioLogoUrl;
  const desktopBackdropUrl =
    aioHeroMeta?.background ||
    activeHero?.anikuraBanner ||
    activeHero?.bannerImage ||
    activeHero?.heroUrl ||
    activeHero?.posterUrl;
  const mobileHeroArtUrl =
    activeHero?.posterUrl ||
    aioHeroMeta?.background ||
    activeHero?.bannerImage ||
    activeHero?.heroUrl;

  const metaParts = activeHero
    ? formatMediaHeroMetaParts(activeHero, mode)
    : {
        ratingLabel: mode === 'movies' ? 'PG-13' : 'TV-14',
        secondaryLabel: mode === 'movies' ? '2025' : '1 season',
        genreLabel: 'Drama',
      };

  const primaryCtaLabel = formatMediaPrimaryCtaLabel(mode, activeHistoryRecord);
  const inWatchlist = activeHero ? isInLibrary(activeHero.id) : false;

  const handleHeroDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    setIsHeroPaused(false);
    if (showcase.heroSlides.length <= 1) return;
    if (info.offset.x < -55 || info.velocity.x < -380) {
      setHeroIndex((prev) =>
        getNextHeroIndex(prev, showcase.heroSlides.length, 'next')
      );
    } else if (info.offset.x > 55 || info.velocity.x > 380) {
      setHeroIndex((prev) =>
        getNextHeroIndex(prev, showcase.heroSlides.length, 'prev')
      );
    }
  };

  const isGenreFiltered = selectedGenre !== 'Featured';
  const nounPlural = mode === 'movies' ? 'Movies' : 'Series';
  const forYouHeading = isGenreFiltered
    ? `${selectedGenre} ${nounPlural}`
    : `${nounPlural} For You`;
  const featuredHeading = `Featured ${nounPlural}`;

  return (
    <div className="min-h-screen bg-black pb-28 text-white">
      <h1 className="sr-only">{nounPlural}</h1>

      {/* Fixed Top-Left Frosted Circular Back Button (IMG_5652-5655 1-to-1) */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        aria-label="Go Back"
        className="liquid-glass-ios26-button fixed top-[max(env(safe-area-inset-top),1rem)] left-[max(env(safe-area-inset-left),1rem)] z-40 flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:top-5 sm:left-6"
      >
        <ChevronLeft className="h-6 w-6 -translate-x-[1px] stroke-[2.3]" aria-hidden="true" />
      </motion.button>

      {/* Edge-to-Edge Hero Showcase (IMG_5652 & IMG_5654 1-to-1) */}
      <section
        aria-label={`Featured ${nounPlural}`}
        className="relative w-full overflow-hidden bg-black"
      >
        <div className="relative min-h-[540px] w-full overflow-hidden bg-black sm:min-h-[600px] lg:min-h-[640px]">
          {activeHero ? (
            <>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <AnimatePresence mode="sync">
                  <motion.div
                    key={activeHero.id}
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.18}
                    onDragStart={() => setIsHeroPaused(true)}
                    onDragEnd={handleHeroDragEnd}
                    onClick={() =>
                      navigate(`/anime/${activeHero.id}`, {
                        state: { anime: activeHero },
                      })
                    }
                    className="pointer-events-auto absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y"
                    style={{ touchAction: 'pan-y' }}
                  >
                    <div className="apple-tv-hero-photo-fade h-full w-full sm:hidden">
                      <ArtworkDisplay
                        imageUrl={mobileHeroArtUrl}
                        alt={activeHeroDisplayTitle}
                        anime={activeHero}
                        artTheme={activeHero.artTheme}
                        variant="hero"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>

                    <div className="apple-tv-hero-photo-fade hidden h-full w-full sm:block">
                      <ArtworkDisplay
                        imageUrl={desktopBackdropUrl}
                        alt={activeHeroDisplayTitle}
                        anime={activeHero}
                        artTheme={activeHero.artTheme}
                        variant="hero"
                        className="h-full w-full object-cover object-[50%_20%]"
                      />
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 via-black/15 to-transparent" />
                <div className="apple-tv-in-depth-blur absolute inset-x-0 bottom-0 h-[44%]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/68 via-36% to-transparent" />
              </div>

              {/* Left-Aligned Hero Overlay Content */}
              <div className="pointer-events-none relative z-10 mx-auto flex min-h-[540px] max-w-7xl flex-col justify-end px-5 pt-64 pb-3 sm:min-h-[600px] sm:px-8 lg:min-h-[640px]">
                <motion.div
                  key={activeHero.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  className="max-w-xl text-left"
                >
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/anime/${activeHero.id}`, {
                        state: { anime: activeHero },
                      })
                    }
                    aria-label={`Open ${activeHeroDisplayTitle}`}
                    className="pointer-events-auto block w-full text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    {effectiveLogoUrl ? (
                      <HeroTitle
                        title={activeHeroDisplayTitle}
                        logoUrl={effectiveLogoUrl}
                        mediaFormat={activeHero.mediaFormat || activeHero.rawFormat}
                        loading={!aioHeroResolved}
                        align="left"
                        maxHeightClassName="max-h-[82px] sm:max-h-[108px]"
                        onLogoError={() => {
                          if (tmdbHeroLogo && !tmdbHeroLogoFailed) setTmdbHeroLogoFailed(true);
                          else setAioHeroLogoFailed(true);
                        }}
                      />
                    ) : (
                      <span className="font-display-cinematic block max-w-lg text-balance text-[38px] leading-[1.03] font-semibold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.92)] sm:text-5xl md:text-6xl">
                        {activeHeroDisplayTitle}
                      </span>
                    )}
                  </button>

                  {/* Single-Line Unboxed Metadata */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px] font-medium text-white/85 tabular-nums sm:text-[13px]">
                    <span>{metaParts.ratingLabel}</span>
                    <span>{metaParts.secondaryLabel}</span>
                    <span>{metaParts.genreLabel}</span>
                  </div>
                </motion.div>

                {/* Primary Left Play CTA + Far-Right '+' Watchlist Toggle */}
                <div className="pointer-events-none mt-4 flex items-center justify-between gap-4">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() =>
                      openPlayer(
                        activeHero.id,
                        activeHistoryRecord?.season || 1,
                        activeHistoryRecord?.episodeNumber ?? activeHistoryRecord?.episode ?? 1,
                        activeHistoryRecord?.currentTime
                      )
                    }
                    className="pointer-events-auto flex min-h-[44px] items-center gap-2.5 pr-4 text-[15px] font-bold tracking-tight text-white transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:text-base"
                  >
                    <Play className="h-4 w-4 fill-white text-white" aria-hidden="true" />
                    <span>{primaryCtaLabel}</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => toggleLibrary(activeHero.id, activeHeroDisplayTitle)}
                    aria-label={
                      inWatchlist
                        ? `Remove ${activeHeroDisplayTitle} from Watchlist`
                        : `Add ${activeHeroDisplayTitle} to Watchlist`
                    }
                    className="pointer-events-auto flex h-11 w-11 items-center justify-end text-white transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    {inWatchlist ? (
                      <Check className="h-6 w-6 stroke-[2.3] text-[#0A84FF]" aria-hidden="true" />
                    ) : (
                      <Plus className="h-6 w-6 stroke-[2.2]" aria-hidden="true" />
                    )}
                  </motion.button>
                </div>

                {/* Centered 6 Pagination Dots */}
                {showcase.heroSlides.length > 1 && (
                  <div
                    className="pointer-events-auto mt-3 flex items-center justify-center gap-2.5"
                    role="tablist"
                    aria-label={`Featured ${nounPlural} slides`}
                  >
                    {showcase.heroSlides.map((slide, idx) => {
                      const active = idx === safeHeroIndex;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-label={`Slide ${idx + 1}: ${getAnimeDisplayTitle(slide, settings.titleLanguage)}`}
                          onClick={() => setHeroIndex(idx)}
                          className="flex h-6 w-3 items-center justify-center focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                        >
                          <span
                            className={`h-[7px] w-[7px] rounded-full transition-colors ${
                              active ? 'bg-white' : 'bg-white/35'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : isLoading ? (
            <div className="min-h-[540px] w-full animate-pulse bg-[#141416] sm:min-h-[600px]" />
          ) : (
            <div className="flex min-h-[540px] flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-lg font-bold text-white">
                Could not load {nounPlural.toLowerCase()}
              </p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        {/* Horizontal Genre Filter Pills Row (IMG_5652 & IMG_5654 1-to-1) */}
        <div
          role="tablist"
          aria-label={`Filter ${nounPlural} by genre`}
          className="scrollbar-hide mx-auto mt-3 flex max-w-7xl items-center gap-2 overflow-x-auto px-5 pb-2 sm:px-8"
        >
          {MEDIA_FILTER_GENRES.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedGenre(genre)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full px-5 py-1.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                  active
                    ? 'border border-white/85 bg-white/10 font-bold text-white'
                    : 'border border-transparent font-semibold text-white/90 hover:text-white'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </section>

      {/* Editorial Catalog Shelves (IMG_5653 & IMG_5655 1-to-1) */}
      <main className="mx-auto mt-5 max-w-7xl space-y-8 sm:mt-7 sm:space-y-10">
        {/* TOP 10 SERIES TODAY / TOP 10 MOVIES TODAY */}
        {showcase.top10.length > 0 && (
          <section aria-labelledby="heading-top10-today">
            <div className="flex items-center gap-3 px-5 sm:px-8">
              <span
                aria-hidden="true"
                className="hbomax-top10-metallic text-[52px] leading-[0.88] tracking-tighter sm:text-[64px]"
              >
                TOP 10
              </span>
              <h2
                id="heading-top10-today"
                className="flex flex-col text-[11px] leading-[1.45] font-medium tracking-[0.26em] text-white/95 uppercase sm:text-[13px]"
              >
                <span>{mode === 'movies' ? 'MOVIES' : 'SERIES'}</span>
                <span>TODAY</span>
              </h2>
            </div>

            <div className="scrollbar-hide mt-2 flex items-end gap-4 overflow-x-auto px-5 pt-1 pb-2 sm:gap-5 sm:px-8">
              {showcase.top10.map((anime, idx) => {
                const key = `top10-${anime.id}`;
                return (
                  <PosterCardWithMenu
                    key={key}
                    anime={anime}
                    rank={idx + 1}
                    menuKey={key}
                    isMenuOpen={openMenuKey === key}
                    onToggleMenu={(k) =>
                      setOpenMenuKey((prev) => (prev === k ? null : k))
                    }
                    onCloseMenu={() => setOpenMenuKey(null)}
                  />
                );
              })}
            </div>
          </section>
        )}

        {/* Series For You / Movies For You */}
        {showcase.forYou.length > 0 && (
          <section aria-labelledby="heading-for-you">
            <h2
              id="heading-for-you"
              className="mb-3 px-5 text-[19px] font-bold tracking-tight text-white sm:px-8 sm:text-[22px]"
            >
              {forYouHeading}
            </h2>
            <div className="scrollbar-hide flex gap-3 overflow-x-auto px-5 pb-1 sm:gap-3.5 sm:px-8">
              {showcase.forYou.map((anime) => {
                const key = `foryou-${anime.id}`;
                return (
                  <PosterCardWithMenu
                    key={key}
                    anime={anime}
                    menuKey={key}
                    isMenuOpen={openMenuKey === key}
                    onToggleMenu={(k) =>
                      setOpenMenuKey((prev) => (prev === k ? null : k))
                    }
                    onCloseMenu={() => setOpenMenuKey(null)}
                  />
                );
              })}
            </div>
          </section>
        )}

        {/* Featured Series / Featured Movies (with 'New Episodes' / 'New' card micro-tags) */}
        {showcase.featuredRow.length > 0 && (
          <section aria-labelledby="heading-featured-row">
            <h2
              id="heading-featured-row"
              className="mb-3 px-5 text-[19px] font-bold tracking-tight text-white sm:px-8 sm:text-[22px]"
            >
              {featuredHeading}
            </h2>
            <div className="scrollbar-hide flex gap-3 overflow-x-auto px-5 pb-1 sm:gap-3.5 sm:px-8">
              {showcase.featuredRow.map((anime) => {
                const key = `featured-${anime.id}`;
                return (
                  <PosterCardWithMenu
                    key={key}
                    anime={anime}
                    badgeLabel={getMediaCardBadge(anime, mode)}
                    menuKey={key}
                    isMenuOpen={openMenuKey === key}
                    onToggleMenu={(k) =>
                      setOpenMenuKey((prev) => (prev === k ? null : k))
                    }
                    onCloseMenu={() => setOpenMenuKey(null)}
                  />
                );
              })}
            </div>
          </section>
        )}

        {/* Just Added */}
        {showcase.justAdded.length > 0 && (
          <section aria-labelledby="heading-just-added">
            <h2
              id="heading-just-added"
              className="mb-3 px-5 text-[19px] font-bold tracking-tight text-white sm:px-8 sm:text-[22px]"
            >
              Just Added
            </h2>
            <div className="scrollbar-hide flex gap-3 overflow-x-auto px-5 pb-1 sm:gap-3.5 sm:px-8">
              {showcase.justAdded.map((anime) => {
                const key = `justadded-${anime.id}`;
                return (
                  <PosterCardWithMenu
                    key={key}
                    anime={anime}
                    menuKey={key}
                    isMenuOpen={openMenuKey === key}
                    onToggleMenu={(k) =>
                      setOpenMenuKey((prev) => (prev === k ? null : k))
                    }
                    onCloseMenu={() => setOpenMenuKey(null)}
                  />
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Floating Liquid Glass Bottom Tab Dock (IMG_5652-5655 1-to-1) */}
      <nav
        aria-label="Primary sections"
        className="pointer-events-none fixed inset-x-0 bottom-3.5 z-40 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="liquid-glass-ios26-pill pointer-events-auto flex items-center gap-1 rounded-full px-2 py-1.5">
          <Link
            to="/"
            aria-label="Home"
            className="flex h-11 w-14 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <Home className="h-[22px] w-[22px]" aria-hidden="true" />
          </Link>

          <Link
            to={mode === 'movies' ? '/tv' : '/movies'}
            aria-label={mode === 'movies' ? 'Switch to Series' : 'Switch to Movies'}
            className="flex h-11 w-16 items-center justify-center rounded-full bg-white/18 text-white transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <TvMinimalPlay className="h-[22px] w-[22px]" aria-hidden="true" />
          </Link>

          <Link
            to="/my"
            onClick={(e) => {
              if (!isAuthenticated) {
                e.preventDefault();
                requestAuth('/my');
              }
            }}
            aria-label="Saved Library"
            className="flex h-11 w-14 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <Bookmark className="h-[22px] w-[22px]" aria-hidden="true" />
          </Link>

          <Link
            to="/search"
            aria-label="Search"
            className="flex h-11 w-14 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <Search className="h-[22px] w-[22px]" aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </div>
  );
}
