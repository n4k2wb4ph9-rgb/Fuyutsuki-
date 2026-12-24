import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { HomeSpotlightCarousel } from '../components/HomeSpotlightCarousel';
import {
  HomeComingSoonSection,
  HomeContinueWatchingSection,
  HomePosterGrid,
  HomeTop10Grid,
} from '../components/HomeGridSections';
import {
  buildHomeCarouselCollections,
  HOME_HERO_FEED_REFRESH_INTERVAL_MS,
} from '../utils/homeCarousels';
import {
  browseAniListAnime,
  fetchAnimeMovies,
  fetchSimulcasts,
} from '../api/anilist';
import type { AnimeEntry } from '../types/anime';
import { fetchAnikuraTop, fetchAnikuraTrending } from '../services/anikuraCatalog';
import { fetchTenraiUpcomingEntries } from '../api/tenrai';

const HOME_GENRES = ['Comedy', 'Action', 'Fantasy', 'Drama', 'Sci-Fi'] as const;

export function HomePage() {
  const [simulcasts, setSimulcasts] = useState<AnimeEntry[]>([]);
  const [comingSoon, setComingSoon] = useState<AnimeEntry[]>([]);
  const [moviesPool, setMoviesPool] = useState<AnimeEntry[]>([]);
  const [anikuraTrending, setAnikuraTrending] = useState<AnimeEntry[]>([]);
  const [anikuraTop, setAnikuraTop] = useState<AnimeEntry[]>([]);
  const [homeFeedRefreshKey, setHomeFeedRefreshKey] = useState(0);
  const [genrePools, setGenrePools] = useState<Record<string, AnimeEntry[]>>({});

  const {
    trendingAnime,
    reloadTrending,
    registerEntries,
  } = useAppState();

  const refreshHomeFeeds = useCallback(() => {
    setHomeFeedRefreshKey((key) => key + 1);
  }, []);

  const refreshHomeCollections = useCallback(() => {
    reloadTrending();
    refreshHomeFeeds();
  }, [reloadTrending, refreshHomeFeeds]);

  const refreshComingSoon = useCallback(() => {
    const controller = new AbortController();
    fetchTenraiUpcomingEntries(controller.signal, [], true)
      .then((entries) => {
        setComingSoon(entries);
        if (entries.length > 0) registerEntries(entries);
      })
      .catch(() => setComingSoon([]));
  }, [registerEntries]);

  // Periodically rebuild the Home grids from fresh AniList and Anikura data.
  useEffect(() => {
    const refreshId = window.setInterval(
      refreshHomeCollections,
      HOME_HERO_FEED_REFRESH_INTERVAL_MS
    );
    return () => window.clearInterval(refreshId);
  }, [refreshHomeCollections]);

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
      // Retain the last successful Home feed pools when a refresh fails.
    });

    return () => controller.abort();
  }, [homeFeedRefreshKey, registerEntries]);

  useEffect(() => {
    const controller = new AbortController();
    fetchTenraiUpcomingEntries(controller.signal)
      .then((entries) => {
        if (controller.signal.aborted) return;
        setComingSoon(entries);
        if (entries.length > 0) registerEntries(entries);
      })
      .catch(() => {
        if (!controller.signal.aborted) setComingSoon([]);
      });
    return () => controller.abort();
  }, [homeFeedRefreshKey, registerEntries]);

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
    <div className="min-h-screen overflow-x-clip bg-black pb-28 text-white">
      <main className="mx-auto min-w-0 max-w-7xl space-y-10 px-5 pt-9 sm:space-y-12 sm:px-8 sm:pt-12">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Discover anime</h1>
          <p className="max-w-2xl text-sm text-white/60 sm:text-base">
            Browse series and films by what you want to watch.
          </p>
        </header>

        <HomeContinueWatchingSection />

        <HomeComingSoonSection items={comingSoon} onRefresh={refreshComingSoon} />

        <HomeTop10Grid items={anikuraTop.length > 0 ? anikuraTop.slice(0, 10) : collections.top10} />

        <HomePosterGrid
          id="heading-tv-shows"
          title="TV Shows"
          to="/tv"
          items={collections.tvShows}
        />

        <HomeSpotlightCarousel
          id="heading-anime-comedies"
          title="Anime Comedies"
          categoryLabel="Comedy"
          seeAllTo="/genre/comedy"
          items={collections.comedySpotlights}
        />

        <HomePosterGrid
          id="heading-movies"
          title="Movies"
          to="/movies"
          items={collections.movies}
        />

        <HomePosterGrid
          id="heading-anime"
          title="Anime"
          to="/genre/free"
          items={collections.animeAll}
        />

        <HomePosterGrid
          id="heading-fantasy"
          title="Fantasy"
          to="/genre/fantasy"
          items={collections.fantasy}
        />

        <HomePosterGrid
          id="heading-action"
          title="Action"
          to="/genre/action"
          items={collections.action}
        />

        <HomePosterGrid
          id="heading-comedy"
          title="Comedy"
          to="/genre/comedy"
          items={collections.comedy}
        />

        <HomeSpotlightCarousel
          id="heading-action-spotlights"
          title="Action Spotlights"
          categoryLabel="Action"
          seeAllTo="/genre/action"
          items={collections.action.slice(0, 8)}
        />

        <HomePosterGrid
          id="heading-drama"
          title="Drama"
          to="/genre/drama"
          items={collections.drama}
        />

        <HomePosterGrid
          id="heading-sci-fi"
          title="Sci-Fi"
          to="/genre/sci-fi"
          items={collections.sciFi}
        />
      </main>
    </div>
  );
}
