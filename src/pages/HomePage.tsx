import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { HomeHeroSection } from '../components/HomeHeroSection';
import { HomeSpotlightGrid } from '../components/HomeSpotlightGrid';
import {
  HomeContinueWatchingSection,
  HomePosterGrid,
  HomeTop10Grid,
} from '../components/HomeGridSections';
import {
  buildAniListHeroDeck,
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

const HOME_GENRES = ['Comedy', 'Action', 'Fantasy', 'Drama', 'Sci-Fi'] as const;

export function HomePage() {
  const [simulcasts, setSimulcasts] = useState<AnimeEntry[]>([]);
  const [moviesPool, setMoviesPool] = useState<AnimeEntry[]>([]);
  const [anikuraTrending, setAnikuraTrending] = useState<AnimeEntry[]>([]);
  const [anikuraTop, setAnikuraTop] = useState<AnimeEntry[]>([]);
  const [homeFeedRefreshKey, setHomeFeedRefreshKey] = useState(0);
  const [genrePools, setGenrePools] = useState<Record<string, AnimeEntry[]>>({});

  const {
    trendingAnime,
    heroAnime,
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

      HOME_GENRES.forEach((genre, idx) => {
        const res = genreResults[idx];
        if (res?.status === 'fulfilled') {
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

  const homeTrending = anikuraTrending.length > 0 ? anikuraTrending : trendingAnime;
  const heroSlides = useMemo(
    () => buildAniListHeroDeck(homeTrending.length > 0 ? homeTrending : heroAnime, 5),
    [homeTrending, heroAnime]
  );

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
    <div className="min-h-screen bg-black pb-28 text-white">
      <HomeHeroSection slides={heroSlides} />

      <main className="mx-auto max-w-7xl space-y-9 pt-4 sm:space-y-11 sm:pt-6">
        <HomeContinueWatchingSection />

        <HomeTop10Grid items={anikuraTop.length > 0 ? anikuraTop.slice(0, 10) : collections.top10} />

        <HomePosterGrid
          id="heading-tv-shows"
          title="TV Shows"
          to="/tv"
          items={collections.tvShows}
        />

        <HomeSpotlightGrid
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

        <HomeSpotlightGrid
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
