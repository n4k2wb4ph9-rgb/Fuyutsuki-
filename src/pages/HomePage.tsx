import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import {
  Play,
  Tv,
  ChevronRight,
  Star,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { HeroTitle } from '../components/HeroTitle';
import { WatchListControls } from '../components/WatchListControls';
import { useAnimeLogoWaterfall } from '../hooks/useAnimeLogoWaterfall';
import {
  clampProgress,
  formatContinueWatchingMeta,
  getContinueWatchingItems,
  getNextHeroIndex,
} from '../utils/catalog';
import { fetchSimulcasts } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import type { AnimeEntry } from '../data/mockData';

export function HomePage() {
  const navigate = useNavigate();
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const [simulcasts, setSimulcasts] = useState<AnimeEntry[]>([]);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [aioHeroMeta, setAioHeroMeta] = useState<AioMetaData | null>(null);
  const [aioHeroLogoFailed, setAioHeroLogoFailed] = useState(false);
  const heroDragOffsetRef = useRef(0);
  const {
    trendingAnime,
    heroAnime,
    catalogMap,
    watchHistory,
    isLoadingTrending,
    userProfile,
    setProfileOpen,
    openPlayer,
    registerEntries,
  } = useAppState();

  useEffect(() => {
    const controller = new AbortController();
    fetchSimulcasts(10, controller.signal)
      .then((list) => {
        if (list.length > 0) {
          setSimulcasts(list);
          registerEntries(list);
        }
      })
      .catch(() => {
        // Fallback to trending filter
      });
    return () => controller.abort();
  }, [registerEntries]);

  // Fresh shuffled hero deck — banners first, then heroUrl fallbacks
  const heroItems = useMemo(() => {
    const source = heroAnime.length > 0 ? heroAnime : trendingAnime;
    const withBanner = source.filter(
      (a) => typeof a.bannerImage === 'string' && a.bannerImage.trim().length > 0
    );
    const withHero = source.filter(
      (a) =>
        !(typeof a.bannerImage === 'string' && a.bannerImage.trim().length > 0) &&
        typeof a.heroUrl === 'string' &&
        a.heroUrl.trim().length > 0
    );
    const pool = [...withBanner, ...withHero].slice(0, 20);
    if (pool.length <= 1) return pool;
    const daySeed = Math.floor(Date.now() / 86_400_000);
    let seed = (daySeed * 9301 + pool.length * 49297) % 233280;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const sessionBoost = Math.random();
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor((rand() * 0.55 + sessionBoost * 0.45) * (i + 1)) % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, Math.min(8, shuffled.length));
  }, [heroAnime, trendingAnime]);

  const safeHeroIndex =
    heroItems.length > 0 ? currentHeroIndex % heroItems.length : 0;
  const activeAnime = heroItems[safeHeroIndex];

  const goHero = (direction: 'next' | 'prev') => {
    if (heroItems.length <= 1) return;
    setCurrentHeroIndex((prev) =>
      getNextHeroIndex(prev, heroItems.length, direction)
    );
  };

  const handleHeroDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    setIsHeroPaused(false);
    const distance = info.offset.x;
    const velocity = info.velocity.x;
    // Swipe left → next, swipe right → previous
    if (distance < -60 || velocity < -400) {
      goHero('next');
    } else if (distance > 60 || velocity > 400) {
      goHero('prev');
    }
    heroDragOffsetRef.current = 0;
  };

  // AIO Metadata (same Stremio-style pipeline as Detail): transparent clear logos
  useEffect(() => {
    if (!activeAnime?.id) {
      setAioHeroMeta(null);
      return;
    }
    const controller = new AbortController();
    setAioHeroMeta(null);
    setAioHeroLogoFailed(false);
    fetchAioMeta(activeAnime.id, {
      title: activeAnime.title,
      type: activeAnime.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioHeroMeta(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioHeroMeta(null);
      });
    return () => controller.abort();
  }, [
    activeAnime?.id,
    activeAnime?.title,
    activeAnime?.mediaFormat,
  ]);

  const {
    logoUrl: heroLogoUrl,
    backdropUrl: tmdbBackdropUrl,
    logoAspectRatio: heroLogoAspectRatio,
    logoLoading: heroLogoLoading,
    logoFailed: heroLogoFailed,
    markLogoFailed: markHeroLogoFailed,
  } = useAnimeLogoWaterfall(activeAnime?.id, activeAnime?.logoUrl, {
    title: activeAnime?.title,
    nativeTitle: activeAnime?.nativeTitle,
    releaseYear: activeAnime?.releaseYear,
    mediaFormat: activeAnime?.mediaFormat,
  });

  // Auto-rotate hero slides every 7s; pause while user is swiping
  useEffect(() => {
    if (heroItems.length <= 1 || isHeroPaused) return;
    const intervalId = window.setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % heroItems.length);
    }, 7000);
    return () => window.clearInterval(intervalId);
  }, [heroItems.length, currentHeroIndex, isHeroPaused]);

  // Prefer AIO Metadata transparent PNG logo (TVDB/TMDB/MAL via addon), then waterfall
  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const waterfallLogo = !heroLogoFailed
    ? heroLogoUrl || activeAnime?.logoUrl || ''
    : '';
  // Never treat a poster as a "logo" — skip if logo URL matches poster
  const posterUrl = activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  const rawLogo = aioLogo || waterfallLogo;
  const effectiveHeroLogoUrl =
    rawLogo && posterUrl && rawLogo === posterUrl ? '' : rawLogo;

  const effectiveHeroBackdropUrl =
    aioHeroMeta?.background ||
    tmdbBackdropUrl ||
    activeAnime?.bannerImage ||
    activeAnime?.heroUrl ||
    activeAnime?.posterUrl;
  const heroGenres = activeAnime
    ? activeAnime.genres.slice(0, 3).join(' • ')
    : '';
  const heroRatingBadge =
    activeAnime?.rating ||
    (activeAnime?.mediaFormat === 'MOVIE' ? 'PG-13' : 'TV-14');
  const heroPlayLabel =
    activeAnime?.mediaFormat === 'MOVIE' ? 'Play' : 'Play Episode 1';

  const continueRecords = getContinueWatchingItems(watchHistory, 10);
  const top10Items = trendingAnime.slice(0, 10);
  const newReleaseItems = [
    ...trendingAnime.slice(4, 12),
    ...trendingAnime.slice(0, 4),
  ].slice(0, 8);
  const simulcastItems =
    simulcasts.length > 0
      ? simulcasts
      : trendingAnime.filter((a) => a.mediaFormat !== 'MOVIE').slice(0, 8);

  return (
    <div className="min-h-screen pb-16">
      {/* Full-Bleed Auto-Rotating Edge-to-Edge Hero Showcase */}
      <section aria-label="Featured Showcase" className="relative w-full">
        <div className="relative min-h-[540px] w-full overflow-hidden bg-black sm:min-h-[620px] lg:min-h-[680px]">
          {/* Floating Transparent Top Bar over Hero Artwork */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/60 via-black/25 to-transparent">
            <div className="mx-auto flex max-w-7xl items-center justify-between pt-4 pr-5 pb-8 pl-[72px] sm:pt-5 sm:pr-8 min-[1400px]:pl-8">
              <h1 className="pointer-events-auto text-3xl font-bold tracking-tight text-white drop-shadow-md sm:text-4xl">
                Home
              </h1>
              <div className="pointer-events-auto flex items-center gap-2.5">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setProfileOpen(true)}
                  aria-label={`Open ${userProfile.name} profile`}
                  className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold tracking-tight text-white"
                >
                  {userProfile.name.slice(0, 2).toUpperCase()}
                </motion.button>
              </div>
            </div>
          </header>

          {activeAnime ? (
            <>
              <div className="pointer-events-none absolute inset-0 z-0">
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
                    onDragStart={() => setIsHeroPaused(true)}
                    onDragEnd={handleHeroDragEnd}
                    onClick={() =>
                      navigate(`/anime/${activeAnime.id}`, {
                        state: { anime: activeAnime },
                      })
                    }
                    className="pointer-events-auto absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y"
                    style={{ touchAction: 'pan-y' }}
                  >
                    <ArtworkDisplay
                      imageUrl={effectiveHeroBackdropUrl}
                      alt={activeAnime.title}
                      artTheme={activeAnime.artTheme}
                      variant="hero"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Seamless Fade to Pure Black */}
              <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-black via-black/80 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-32 bg-gradient-to-b from-black/50 to-transparent" />

              <div className="pointer-events-none relative z-10 mx-auto flex min-h-[540px] max-w-5xl flex-col items-center justify-end px-5 pb-6 text-center sm:min-h-[620px] sm:px-8 sm:pb-8 lg:min-h-[680px]">
                <motion.div
                  key={activeAnime.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col items-center text-center"
                >
                  {/* Subtle "New" / "Trending" Badge */}
                  <span className="mb-3 inline-flex items-center rounded-full border border-white/15 bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-white/90 uppercase backdrop-blur-md">
                    {safeHeroIndex === 0 ? 'New' : 'Trending'}
                  </span>

                  {/* Centered Apple TV Top Shelf Stylized Logo or Condensed Text Fallback */}
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/anime/${activeAnime.id}`, {
                        state: { anime: activeAnime },
                      })
                    }
                    className="pointer-events-auto flex w-full flex-col items-center focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <HeroTitle
                      title={activeAnime.title}
                      logoUrl={effectiveHeroLogoUrl}
                      logoAspectRatio={aioLogo ? undefined : heroLogoAspectRatio}
                      loading={!aioLogo && heroLogoLoading}
                      align="center"
                      onLogoError={() => {
                        if (aioLogo) {
                          setAioHeroLogoFailed(true);
                        } else {
                          markHeroLogoFailed();
                        }
                      }}
                    />
                  </button>

                  {/* Genres & Score / Content Rating */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-gray-300 sm:text-sm">
                    <span>{heroGenres}</span>
                    <span aria-hidden="true" className="text-gray-500">
                      •
                    </span>
                    <span className="tabular-nums text-white">
                      {activeAnime.releaseYear}
                    </span>
                    {typeof activeAnime.averageScore === 'number' && (
                      <>
                        <span aria-hidden="true" className="text-gray-500">
                          •
                        </span>
                        <span className="tabular-nums text-white">
                          {activeAnime.averageScore}%
                        </span>
                      </>
                    )}
                    <span className="rounded border border-white/40 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                      {heroRatingBadge}
                    </span>
                  </div>

                  {/* Synopsis snippet + MORE link */}
                  <p className="pointer-events-auto mt-2.5 line-clamp-2 max-w-xl text-xs leading-relaxed text-gray-300 sm:text-sm">
                    {activeAnime.synopsis}{' '}
                    <Link
                      to={`/anime/${activeAnime.id}`}
                      state={{ anime: activeAnime }}
                      className="ml-1 inline-flex rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase hover:bg-white/25"
                    >
                      MORE
                    </Link>
                  </p>

                  {/* Primary Play Pill + Favorite / Add to List / Follow */}
                  <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => openPlayer(activeAnime.id, 1, 1)}
                      className="flex h-12 items-center justify-center gap-2 rounded-full bg-white px-8 text-base font-bold tracking-tight text-black shadow-xl"
                    >
                      <Play
                        className="h-4 w-4 fill-black text-black"
                        aria-hidden="true"
                      />
                      <span>{heroPlayLabel}</span>
                    </motion.button>

                    <WatchListControls
                      animeId={activeAnime.id}
                      animeTitle={activeAnime.title}
                      compact
                    />
                  </div>
                </motion.div>

                {/* Interactive Animated Pill Pagination Dots */}
                <div
                  className="pointer-events-auto mt-6 flex items-center justify-center gap-2"
                  role="tablist"
                  aria-label="Featured slides — swipe left or right to change"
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
                        onClick={() => setCurrentHeroIndex(idx)}
                        whileTap={{ scale: 0.95 }}
                        animate={{
                          width: isCurrent ? 26 : 8,
                          backgroundColor: isCurrent
                            ? 'rgba(255, 255, 255, 1)'
                            : 'rgba(255, 255, 255, 0.35)',
                        }}
                        transition={{
                          type: 'spring',
                          stiffness: 380,
                          damping: 28,
                        }}
                        className="h-2 rounded-full"
                      />
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="h-[540px] w-full animate-pulse bg-[#1C1C1E] sm:h-[620px]" />
          )}
        </div>
      </section>

      {/* Main Carousels Stack */}
      <div className="mx-auto mt-8 max-w-7xl space-y-12">
        {/* Continue Watching Carousel */}
        <section aria-labelledby="heading-continue-watching">
          <div className="px-5 sm:px-8">
            <Link
              to="/library"
              className="group mb-4 inline-flex items-center gap-1 text-left"
            >
              <h2
                id="heading-continue-watching"
                className="text-2xl font-bold tracking-tight text-white"
              >
                Continue Watching
              </h2>
              <ChevronRight
                className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="scrollbar-hide flex gap-4 overflow-x-auto px-5 pb-2 sm:px-8">
            {continueRecords.length === 0 ? (
              <div className="liquid-glass-surface flex w-full max-w-md items-center justify-between gap-4 rounded-2xl border border-white/10 p-5">
                <div>
                  <p className="text-sm font-bold text-white">
                    No episodes in progress yet
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    Start watching any anime and your resume spot will appear here.
                  </p>
                </div>
                <Link
                  to="/browse"
                  className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-bold text-black"
                >
                  Browse
                </Link>
              </div>
            ) : (
              continueRecords.map((record) => {
                const catalogAnime =
                  catalogMap[record.animeId] ||
                  trendingAnime.find((a) => a.id === record.animeId);
                const epNumber = record.episodeNumber ?? record.episode ?? 1;
                const displayTitle =
                  catalogAnime?.title || record.title || `Anime #${record.animeId}`;
                const imageUrl =
                  catalogAnime?.heroUrl ||
                  catalogAnime?.bannerImage ||
                  catalogAnime?.posterUrl ||
                  record.heroUrl ||
                  record.posterUrl ||
                  '';
                const artTheme = catalogAnime?.artTheme ?? 'obsidian';
                const hasWatchedTime =
                  typeof record.currentTime === 'number' && record.currentTime >= 1;
                const computedPct =
                  typeof record.currentTime === 'number' &&
                  typeof record.duration === 'number' &&
                  record.duration > 0
                    ? Math.max(
                        hasWatchedTime ? 4 : 0,
                        clampProgress((record.currentTime / record.duration) * 100)
                      )
                    : Math.max(hasWatchedTime ? 4 : 0, clampProgress(record.progress));
                const label = formatContinueWatchingMeta(record);

                return (
                  <div
                    key={`${record.animeId}-${record.season}-${epNumber}`}
                    className="w-[272px] shrink-0 sm:w-[308px]"
                  >
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() =>
                        openPlayer(
                          record.animeId,
                          record.season,
                          epNumber,
                          record.currentTime
                        )
                      }
                      aria-label={`Continue watching ${displayTitle} ${label}`}
                      className="relative block aspect-video w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E] text-left"
                    >
                      <ArtworkDisplay
                        imageUrl={imageUrl}
                        alt={displayTitle}
                        artTheme={artTheme}
                        variant="landscape"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/65 to-transparent" />

                      <div className="absolute right-3.5 bottom-4.5 left-3.5 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold tracking-tight text-white drop-shadow">
                            {displayTitle}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-gray-200">
                            <Play
                              className="h-3.5 w-3.5 shrink-0 fill-white text-white"
                              aria-hidden="true"
                            />
                            <span className="truncate tabular-nums">{label}</span>
                          </div>
                        </div>
                      </div>

                      {/* Subtle progress bar at bottom */}
                      <div className="absolute right-3.5 bottom-2.5 left-3.5 h-1 overflow-hidden rounded-full bg-white/25">
                        <div
                          className="h-full rounded-full bg-white"
                          style={{ width: `${computedPct}%` }}
                        />
                      </div>
                    </motion.button>
                    <div className="mt-1.5 flex items-center justify-between px-1">
                      <Link
                        to={`/anime/${record.animeId}`}
                        state={catalogAnime ? { anime: catalogAnime } : undefined}
                        className="truncate text-xs font-medium text-gray-400 transition-colors hover:text-white"
                      >
                        {record.episodeTitle || `Episode ${epNumber}`}
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Top 10 TV Shows Carousel */}
        <section aria-labelledby="heading-top-10">
          <div className="flex items-center justify-between px-5 sm:px-8">
            <Link
              to="/tv"
              className="group mb-4 inline-flex items-center gap-1 text-left"
            >
              <h2
                id="heading-top-10"
                className="text-2xl font-bold tracking-tight text-white"
              >
                Top 10 TV Shows
              </h2>
              <ChevronRight
                className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
                aria-hidden="true"
              />
            </Link>
            {isLoadingTrending && (
              <span className="mb-4 text-xs font-medium text-gray-500">
                Syncing AniList…
              </span>
            )}
          </div>

          <div className="scrollbar-hide flex items-end gap-5 overflow-x-auto px-6 pt-12 pb-3 sm:gap-8 sm:px-10">
            {top10Items.map((show, idx) => {
              const rank = idx + 1;
              return (
                <motion.button
                  key={show.id}
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() =>
                    navigate(`/anime/${show.id}`, { state: { anime: show } })
                  }
                  aria-label={`#${rank} ${show.title}, ${show.genre}`}
                  className="group relative flex shrink-0 items-end text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <span
                    aria-hidden="true"
                    className={`top10-rank-numeral relative z-0 inline-block select-none text-transparent leading-[0.74] ${
                      rank >= 10
                        ? 'text-[235px] tracking-[-0.11em] sm:text-[280px]'
                        : 'text-[296px] sm:text-[352px]'
                    }`}
                  >
                    {rank}
                  </span>

                  <div
                    className={`relative z-10 aspect-[2/3] w-[138px] overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E] shadow-[0_14px_34px_rgba(0,0,0,0.85)] sm:w-[160px] ${
                      rank >= 10 ? '-ml-14 sm:-ml-16' : '-ml-10 sm:-ml-12'
                    }`}
                  >
                    <ArtworkDisplay
                      imageUrl={show.posterUrl}
                      alt={show.title}
                      title={show.posterUrl ? undefined : show.title}
                      artTheme={show.artTheme}
                      variant="poster"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent" />
                    <div className="absolute right-3 bottom-3 left-3">
                      <p className="line-clamp-2 text-sm font-bold leading-tight tracking-tight text-white">
                        {show.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-gray-400">
                        {show.genre}
                      </p>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* New Releases Carousel */}
        <section aria-labelledby="heading-new-releases">
          <div className="px-5 sm:px-8">
            <Link
              to="/movies"
              className="group mb-4 inline-flex items-center gap-1 text-left"
            >
              <h2
                id="heading-new-releases"
                className="text-2xl font-bold tracking-tight text-white"
              >
                New Releases
              </h2>
              <ChevronRight
                className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="scrollbar-hide flex gap-4 overflow-x-auto px-5 pb-4 sm:px-8">
            {newReleaseItems.map((item) => (
              <motion.div
                key={`nr-${item.id}`}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                className="w-[146px] shrink-0 sm:w-[168px]"
              >
                <Link
                  to={`/anime/${item.id}`}
                  state={{ anime: item }}
                  className="block text-left"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]">
                    <ArtworkDisplay
                      imageUrl={item.posterUrl}
                      alt={item.title}
                      title={item.posterUrl ? undefined : item.title}
                      artTheme={item.artTheme}
                      variant="poster"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
                    <span
                      aria-label="Apple TV Series"
                      className="liquid-glass absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-md text-white/95"
                    >
                      <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-2 truncate text-left text-sm font-bold tracking-tight">
                    {item.title}
                  </p>
                  <p className="text-left text-xs text-gray-400">
                    {item.genre}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Simulcasts Carousel */}
        <section aria-labelledby="heading-simulcasts">
          <div className="px-5 sm:px-8">
            <Link
              to="/schedule"
              className="group mb-4 inline-flex items-center gap-1 text-left"
            >
              <h2
                id="heading-simulcasts"
                className="text-2xl font-bold tracking-tight"
              >
                Simulcasts
              </h2>
              <ChevronRight
                className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="scrollbar-hide flex gap-4 overflow-x-auto px-5 pb-4 sm:px-8">
            {simulcastItems.map((item) => (
              <motion.div
                key={`sim-${item.id}`}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                className="w-[146px] shrink-0 sm:w-[168px]"
              >
                <Link
                  to={`/anime/${item.id}`}
                  state={{ anime: item }}
                  className="block text-left"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]">
                    <ArtworkDisplay
                      imageUrl={item.posterUrl}
                      alt={item.title}
                      title={item.posterUrl ? undefined : item.title}
                      artTheme={item.artTheme}
                      variant="poster"
                    />
                  </div>
                  <p className="mt-2 truncate text-left text-sm font-bold tracking-tight">
                    {item.title}
                  </p>
                  <p className="flex items-center gap-1 text-left text-xs text-gray-400">
                    <span>Show</span>
                    <span>·</span>
                    <span>{item.releaseYear}</span>
                    {typeof item.averageScore === 'number' && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-400">
                          <Star className="h-3 w-3 fill-current" />
                          {(item.averageScore / 10).toFixed(1)}
                        </span>
                      </>
                    )}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
