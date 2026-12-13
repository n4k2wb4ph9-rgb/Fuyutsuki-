import { useEffect, useMemo, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { HomeHeroSection } from '../components/HomeHeroSection';
import { AmbientColorBackdrop } from '../components/AmbientColorBackdrop';
import { HomeSpotlightCarousel } from '../components/HomeSpotlightCarousel';
import {
  HomeContinueWatchingCarousel,
  HomePosterCarousel,
  HomeTop10Carousel,
} from '../components/HomePosterCarousel';
import { getNextHeroIndex } from '../utils/catalog';
import { buildHomeCarouselCollections } from '../utils/homeCarousels';
import {
  browseAniListAnime,
  fetchAnimeMovies,
  fetchSimulcasts,
} from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import type { AnimeEntry } from '../data/mockData';
import { ALL_ANIME_LIST } from '../data/mockData';

const HOME_GENRES = ['Comedy', 'Action', 'Fantasy', 'Drama', 'Sci-Fi'] as const;

export function HomePage() {
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const [simulcasts, setSimulcasts] = useState<AnimeEntry[]>([]);
  const [moviesPool, setMoviesPool] = useState<AnimeEntry[]>([]);
  const [genrePools, setGenrePools] = useState<Record<string, AnimeEntry[]>>({});
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [aioHeroMeta, setAioHeroMeta] = useState<AioMetaData | null>(null);
  const [aioHeroResolved, setAioHeroResolved] = useState(false);
  const [aioHeroLogoFailed, setAioHeroLogoFailed] = useState(false);

  const {
    trendingAnime,
    heroAnime,
    isLoadingTrending,
    reloadTrending,
    registerEntries,
    settings,
  } = useAppState();

  useEffect(() => {
    const controller = new AbortController();

    async function loadHomeFeeds() {
      const [simResult, moviesResult, ...genreResults] = await Promise.allSettled([
        fetchSimulcasts(14, controller.signal),
        fetchAnimeMovies(14, controller.signal),
        ...HOME_GENRES.map((genre) =>
          browseAniListAnime(
            { genre, sort: 'POPULARITY', perPage: 14 },
            controller.signal
          )
        ),
      ]);

      if (controller.signal.aborted) return;

      const allToRegister: AnimeEntry[] = [];

      if (simResult.status === 'fulfilled' && simResult.value.length > 0) {
        setSimulcasts(simResult.value);
        allToRegister.push(...simResult.value);
      }

      if (moviesResult.status === 'fulfilled' && moviesResult.value.length > 0) {
        setMoviesPool(moviesResult.value);
        allToRegister.push(...moviesResult.value);
      }

      const nextGenres: Record<string, AnimeEntry[]> = {};
      HOME_GENRES.forEach((genre, idx) => {
        const res = genreResults[idx];
        if (res?.status === 'fulfilled' && res.value.length > 0) {
          nextGenres[genre] = res.value;
          allToRegister.push(...res.value);
        }
      });

      if (Object.keys(nextGenres).length > 0) {
        setGenrePools(nextGenres);
      }

      if (allToRegister.length > 0) {
        registerEntries(allToRegister);
      }
    }

    loadHomeFeeds().catch(() => {
      // Retain existing trending pool cleanly if offline
    });

    return () => controller.abort();
  }, [registerEntries]);

  // Curated hero deck — banners first, then heroUrl fallbacks, then ALL_ANIME_LIST fallback
  const heroItems = useMemo(() => {
    const source =
      heroAnime.length > 0
        ? heroAnime
        : trendingAnime.length > 0
        ? trendingAnime
        : ALL_ANIME_LIST;
    const withBanner = source.filter(
      (a) => typeof a.bannerImage === 'string' && a.bannerImage.trim().length > 0
    );
    const withHero = source.filter(
      (a) =>
        !(typeof a.bannerImage === 'string' && a.bannerImage.trim().length > 0) &&
        typeof a.heroUrl === 'string' &&
        a.heroUrl.trim().length > 0
    );
    const withPoster = source.filter(
      (a) =>
        !(typeof a.bannerImage === 'string' && a.bannerImage.trim().length > 0) &&
        !(typeof a.heroUrl === 'string' && a.heroUrl.trim().length > 0) &&
        typeof a.posterUrl === 'string' &&
        a.posterUrl.trim().length > 0
    );
    const pool = [...withBanner, ...withHero, ...withPoster, ...source].slice(0, 12);
    return pool.length > 0 ? pool.slice(0, Math.min(7, pool.length)) : ALL_ANIME_LIST.slice(0, 5);
  }, [heroAnime, trendingAnime]);

  const safeHeroIndex =
    heroItems.length > 0 ? currentHeroIndex % heroItems.length : 0;
  const activeAnime = heroItems[safeHeroIndex];

  const handleHeroSwipe = (direction: 'next' | 'prev') => {
    if (heroItems.length <= 1) return;
    setCurrentHeroIndex((prev) =>
      getNextHeroIndex(prev, heroItems.length, direction)
    );
  };

  // Fetch clear transparent logo & backdrop for active hero item
  useEffect(() => {
    if (!activeAnime?.id) {
      setAioHeroMeta(null);
      setAioHeroResolved(true);
      return;
    }
    const controller = new AbortController();
    setAioHeroMeta(null);
    setAioHeroResolved(false);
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
      })
      .finally(() => {
        if (!controller.signal.aborted) setAioHeroResolved(true);
      });

    return () => controller.abort();
  }, [activeAnime?.id, activeAnime?.title, activeAnime?.mediaFormat]);

  // Auto-rotate hero slides every 7s; pause while user is interacting
  useEffect(() => {
    if (heroItems.length <= 1 || isHeroPaused) return;
    const intervalId = window.setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % heroItems.length);
    }, 7000);
    return () => window.clearInterval(intervalId);
  }, [heroItems.length, currentHeroIndex, isHeroPaused]);

  const aioLogo =
    !aioHeroLogoFailed && aioHeroMeta?.logo && aioHeroMeta.logo.trim()
      ? aioHeroMeta.logo.trim()
      : '';
  const posterUrl = activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  const effectiveHeroLogoUrl =
    aioLogo && aioLogo !== posterUrl ? aioLogo : '';

  const effectiveHeroBackdropUrl =
    aioHeroMeta?.background ||
    activeAnime?.bannerImage ||
    activeAnime?.heroUrl ||
    activeAnime?.posterUrl;

  const collections = useMemo(
    () =>
      buildHomeCarouselCollections({
        trending: trendingAnime,
        moviesPool,
        simulcastsPool: simulcasts,
        genrePools,
      }),
    [trendingAnime, moviesPool, simulcasts, genrePools]
  );

  return (
    <div className="relative isolate min-h-screen bg-black pb-16 text-white">
      {/* One continuous artwork-derived surface behind both the hero and its shelves. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 ${settings.fullPageAmbientColors ? 'bottom-0' : 'h-[1250px] sm:h-[1450px]'}`}
        style={settings.fullPageAmbientColors ? undefined : {
          maskImage: 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
        }}
      >
        <AmbientColorBackdrop
          enabled={settings.dynamicAmbientColors}
          imageUrl={activeAnime?.posterUrl || effectiveHeroBackdropUrl}
          fullPage={settings.fullPageAmbientColors}
          colorHex={activeAnime?.coverColor || activeAnime?.artTheme.accent}
          intensity={settings.ambientColorIntensity}
          className="sm:hidden"
          testId="home-ambient-background"
        />
        <AmbientColorBackdrop
          enabled={settings.dynamicAmbientColors}
          imageUrl={effectiveHeroBackdropUrl}
          fullPage={settings.fullPageAmbientColors}
          colorHex={activeAnime?.coverColor || activeAnime?.artTheme.accent}
          intensity={settings.ambientColorIntensity}
          className="hidden sm:block"
          testId="home-desktop-ambient-background"
        />
      </div>
      <HomeHeroSection
        heroItems={heroItems}
        safeHeroIndex={safeHeroIndex}
        activeAnime={activeAnime}
        effectiveHeroBackdropUrl={effectiveHeroBackdropUrl}
        effectiveHeroLogoUrl={effectiveHeroLogoUrl}
        aioHeroResolved={aioHeroResolved}
        isLoadingTrending={isLoadingTrending}
        onSelectIndex={setCurrentHeroIndex}
        onSwipe={handleHeroSwipe}
        onPauseChange={setIsHeroPaused}
        onLogoError={() => setAioHeroLogoFailed(true)}
        onRetryCatalog={reloadTrending}
      />

      <main className="relative z-10 mx-auto mt-6 max-w-7xl space-y-9 sm:mt-8 sm:space-y-11">
        <HomeContinueWatchingCarousel />

        <HomeTop10Carousel items={collections.top10} />

        <HomePosterCarousel
          id="heading-tv-shows"
          title="TV Shows"
          to="/tv"
          items={collections.tvShows}
        />

        {/* Editorial Spotlight Carousel (Apple TV "Criminal Comedies" layout for Anime) */}
        <HomeSpotlightCarousel
          id="heading-anime-comedies"
          title="Anime Comedies"
          categoryLabel="Comedy"
          seeAllTo="/genre/comedy"
          items={collections.comedySpotlights}
        />

        <HomePosterCarousel
          id="heading-movies"
          title="Movies"
          to="/movies"
          items={collections.movies}
        />

        <HomePosterCarousel
          id="heading-anime"
          title="Anime"
          to="/genre/free"
          items={collections.animeAll}
        />

        <HomePosterCarousel
          id="heading-fantasy"
          title="Fantasy"
          to="/genre/fantasy"
          items={collections.fantasy}
        />

        <HomePosterCarousel
          id="heading-action"
          title="Action"
          to="/genre/action"
          items={collections.action}
        />

        <HomePosterCarousel
          id="heading-comedy"
          title="Comedy"
          to="/genre/comedy"
          items={collections.comedy}
        />

        {/* Second Editorial Spotlight Carousel for Action & Dark Fantasy */}
        <HomeSpotlightCarousel
          id="heading-action-spotlights"
          title="Action Spotlights"
          categoryLabel="Action"
          seeAllTo="/genre/action"
          items={collections.action.slice(0, 8)}
        />

        <HomePosterCarousel
          id="heading-drama"
          title="Drama"
          to="/genre/drama"
          items={collections.drama}
        />

        <HomePosterCarousel
          id="heading-sci-fi"
          title="Sci-Fi"
          to="/genre/sci-fi"
          items={collections.sciFi}
        />
      </main>
    </div>
  );
}
