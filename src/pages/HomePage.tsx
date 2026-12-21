import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  buildAniListHeroDeck,
  buildHomeCarouselCollections,
  HOME_HERO_FEED_REFRESH_INTERVAL_MS,
  HOME_HERO_ROTATION_INTERVAL_MS,
} from '../utils/homeCarousels';
import {
  browseAniListAnime,
  fetchAnimeMovies,
  fetchSimulcasts,
} from '../api/anilist';
import type { AnimeEntry } from '../types/anime';
import { useResolvedAnimeArtwork } from '../hooks/useResolvedAnimeArtwork';
import { fetchAnikuraTop, fetchAnikuraTrending } from '../services/anikuraCatalog';

const HOME_GENRES = ['Comedy', 'Action', 'Fantasy', 'Drama', 'Sci-Fi'] as const;

export function HomePage() {
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const [simulcasts, setSimulcasts] = useState<AnimeEntry[]>([]);
  const [moviesPool, setMoviesPool] = useState<AnimeEntry[]>([]);
  const [anikuraTrending, setAnikuraTrending] = useState<AnimeEntry[]>([]);
  const [anikuraTop, setAnikuraTop] = useState<AnimeEntry[]>([]);
  const [homeFeedRefreshKey, setHomeFeedRefreshKey] = useState(0);
  const [genrePools, setGenrePools] = useState<Record<string, AnimeEntry[]>>({});
  const [isHeroPaused, setIsHeroPaused] = useState(false);

  const {
    trendingAnime,
    isLiveAniList,
    isLoadingTrending,
    reloadTrending,
    registerEntries,
    settings,
  } = useAppState();

  const refreshHomeFeeds = useCallback(() => {
    setHomeFeedRefreshKey((key) => key + 1);
  }, []);

  const refreshAllHomeCarousels = useCallback(() => {
    reloadTrending();
    refreshHomeFeeds();
  }, [reloadTrending, refreshHomeFeeds]);

  // Periodically rebuild every Home shelf and hero deck from fresh AniList data.
  useEffect(() => {
    const refreshId = window.setInterval(
      refreshAllHomeCarousels,
      HOME_HERO_FEED_REFRESH_INTERVAL_MS
    );
    return () => window.clearInterval(refreshId);
  }, [refreshAllHomeCarousels]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHomeFeeds() {
      const [trendingResult, airingTopResult, popularTopResult, simResult, moviesResult, ...genreResults] = await Promise.allSettled([
        fetchAnikuraTrending({ window: '24h', limit: 10, signal: controller.signal }),
        fetchAnikuraTop('airing', { page: 1, limit: 24, signal: controller.signal }),
        fetchAnikuraTop('popular', { page: 1, limit: 24, signal: controller.signal }),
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

      if (trendingResult.status === 'fulfilled') {
        setAnikuraTrending(trendingResult.value);
        allToRegister.push(...trendingResult.value);
      }

      const topResults = [airingTopResult, popularTopResult];
      const successfulTopResults = topResults.filter(
        (result): result is PromiseFulfilledResult<AnimeEntry[]> => result.status === 'fulfilled'
      );
      if (successfulTopResults.length > 0) {
        const seenTopIds = new Set<string>();
        const nextTop = successfulTopResults.flatMap((result) => result.value).filter((entry) => {
          if (seenTopIds.has(entry.id)) return false;
          seenTopIds.add(entry.id);
          return true;
        });
        setAnikuraTop(nextTop);
        allToRegister.push(...nextTop);
      }

      if (simResult.status === 'fulfilled') {
        setSimulcasts(simResult.value);
        allToRegister.push(...simResult.value);
      }

      if (moviesResult.status === 'fulfilled') {
        setMoviesPool(moviesResult.value);
        allToRegister.push(...moviesResult.value);
      }

      const nextGenres: Record<string, AnimeEntry[]> = {};
      HOME_GENRES.forEach((genre, idx) => {
        const res = genreResults[idx];
        if (res?.status === 'fulfilled') {
          nextGenres[genre] = res.value;
          allToRegister.push(...res.value);
        }
      });
      setGenrePools((previous) => {
        const refreshedGenres = { ...previous };
        HOME_GENRES.forEach((genre, idx) => {
          const res = genreResults[idx];
          if (res?.status === 'fulfilled') {
            refreshedGenres[genre] = res.value;
          }
        });
        return refreshedGenres;
      });

      if (allToRegister.length > 0) {
        registerEntries(allToRegister);
      }
    }

    loadHomeFeeds().catch(() => {
      // Retain the last successful carousel pools when a feed refresh fails.
    });

    return () => controller.abort();
  }, [homeFeedRefreshKey, registerEntries]);

  // The featured carousel is sourced only from AniList's live trending feed;
  // don't fall back to old catalog/demo titles while that feed is unavailable.
  const heroItems = useMemo(
    () => buildAniListHeroDeck(isLiveAniList ? trendingAnime : []),
    [isLiveAniList, trendingAnime]
  );
  const heroDeckKey = heroItems.map((item) => item.id).join('|');

  useEffect(() => {
    setCurrentHeroIndex(0);
  }, [heroDeckKey]);

  const safeHeroIndex =
    heroItems.length > 0 ? currentHeroIndex % heroItems.length : 0;
  const activeAnime = heroItems[safeHeroIndex];

  const handleHeroSwipe = (direction: 'next' | 'prev') => {
    if (heroItems.length <= 1) return;
    setCurrentHeroIndex((prev) =>
      getNextHeroIndex(prev, heroItems.length, direction)
    );
  };

  const resolvedHomeArtwork = useResolvedAnimeArtwork(activeAnime, 1);

  // Cycle through live AniList titles frequently; pause while the user interacts.
  useEffect(() => {
    if (heroItems.length <= 1 || isHeroPaused) return;
    const intervalId = window.setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % heroItems.length);
    }, HOME_HERO_ROTATION_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [heroItems.length, isHeroPaused]);

  // Featured-slide artwork is TMDB-only: use its resolved poster/logo or render
  // the AniList title as text rather than reviving stale provider art.
  const effectiveHeroLogoUrl = resolvedHomeArtwork.logoUrl || '';
  const effectiveHeroBackdropUrl =
    resolvedHomeArtwork.posterUrl || resolvedHomeArtwork.heroUrl || undefined;

  const homeTrending = anikuraTrending.length > 0 ? anikuraTrending : trendingAnime;
  const collections = useMemo(
    () =>
      buildHomeCarouselCollections({
        trending: homeTrending,
        moviesPool,
        simulcastsPool: simulcasts,
        genrePools,
      }),
    [homeTrending, moviesPool, simulcasts, genrePools]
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
          imageUrl={effectiveHeroBackdropUrl}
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
        logoAspectRatio={resolvedHomeArtwork.logoAspectRatio}
        isArtworkResolved={!resolvedHomeArtwork.isLoading}
        isLoadingTrending={isLoadingTrending}
        onSelectIndex={setCurrentHeroIndex}
        onSwipe={handleHeroSwipe}
        onPauseChange={setIsHeroPaused}
        onLogoError={resolvedHomeArtwork.reportLogoError}
        onRetryCatalog={reloadTrending}
      />

      <main className="relative z-10 mx-auto mt-6 max-w-7xl space-y-9 sm:mt-8 sm:space-y-11">
        <HomeContinueWatchingCarousel />

        <HomeTop10Carousel items={anikuraTop.length > 0 ? anikuraTop.slice(0, 10) : collections.top10} />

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
