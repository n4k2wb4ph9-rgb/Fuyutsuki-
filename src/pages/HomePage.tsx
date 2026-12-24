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
  fetchUnreleasedAnime,
} from '../api/anilist';
import type { AioMetaData } from '../api/aioMeta';
import type { AnimeEntry } from '../types/anime';
import { ALL_ANIME_LIST } from '../types/anime';
import {
  normalizeMediaType,
  useResolvedArtwork,
  type ArtworkResolveRequest,
} from '../services/artworkResolver';
import { fetchTmdbDetailArtwork } from '../api/tmdbArtwork';
import { fetchTenraiUpcomingEntries } from '../api/tenrai';
import {
  pickHomeHeroBackdropUrl,
  pickHomeHeroLogoUrl,
  preferMainSeriesHeroItems,
  toHighestResImageUrl,
} from '../utils/homeHeroArtwork';
import {
  fetchAnikuraTop,
  fetchAnikuraTrending,
  fetchMergedAnimeMetadata,
  type AnikuraMetadata,
} from '../services/anikuraCatalog';

const HOME_GENRES = ['Comedy', 'Action', 'Fantasy', 'Drama', 'Sci-Fi'] as const;

export function HomePage() {
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const [simulcasts, setSimulcasts] = useState<AnimeEntry[]>([]);
  const [moviesPool, setMoviesPool] = useState<AnimeEntry[]>([]);
  const [unreleasedAnime, setUnreleasedAnime] = useState<AnimeEntry[]>([]);
  const [tenraiUpcoming, setTenraiUpcoming] = useState<AnimeEntry[]>([]);
  const [anikuraTrending, setAnikuraTrending] = useState<AnimeEntry[]>([]);
  const [anikuraTop, setAnikuraTop] = useState<AnimeEntry[]>([]);
  const [genrePools, setGenrePools] = useState<Record<string, AnimeEntry[]>>({});
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [aioHeroMeta, setAioHeroMeta] = useState<AioMetaData | null>(null);
  const [anikuraHeroMeta, setAnikuraHeroMeta] = useState<AnikuraMetadata | null>(null);
  /** Same TMDB poster DetailPage uses for season 1 hero. */
  const [detailMatchPosterUrl, setDetailMatchPosterUrl] = useState<string>('');
  const [detailMatchLogoUrl, setDetailMatchLogoUrl] = useState<string>('');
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
      const [trendingResult, airingTopResult, popularTopResult, simResult, moviesResult, unreleasedResult, ...genreResults] = await Promise.allSettled([
        fetchAnikuraTrending({ window: '24h', limit: 10, signal: controller.signal }),
        fetchAnikuraTop('airing', { page: 1, limit: 24, signal: controller.signal }),
        fetchAnikuraTop('popular', { page: 1, limit: 24, signal: controller.signal }),
        fetchSimulcasts(14, controller.signal),
        fetchAnimeMovies(14, controller.signal),
        fetchUnreleasedAnime(14, controller.signal),
        ...HOME_GENRES.map((genre) =>
          browseAniListAnime(
            { genre, sort: 'POPULARITY', perPage: 14 },
            controller.signal
          )
        ),
      ]);

      if (controller.signal.aborted) return;

      const allToRegister: AnimeEntry[] = [];

      if (trendingResult.status === 'fulfilled' && trendingResult.value.length > 0) {
        setAnikuraTrending(trendingResult.value);
        allToRegister.push(...trendingResult.value);
      }

      const topCandidates = [
        ...(popularTopResult.status === 'fulfilled' ? popularTopResult.value : []),
        ...(airingTopResult.status === 'fulfilled' ? airingTopResult.value : []),
      ];
      const seenTopIds = new Set<string>();
      const uniqueTop = topCandidates.filter((entry) => {
        if (seenTopIds.has(entry.id)) return false;
        seenTopIds.add(entry.id);
        return true;
      });
      if (uniqueTop.length > 0) {
        setAnikuraTop(uniqueTop);
        allToRegister.push(...uniqueTop);
      }

      if (simResult.status === 'fulfilled' && simResult.value.length > 0) {
        setSimulcasts(simResult.value);
        allToRegister.push(...simResult.value);
      }

      if (moviesResult.status === 'fulfilled' && moviesResult.value.length > 0) {
        setMoviesPool(moviesResult.value);
        allToRegister.push(...moviesResult.value);
      }

      if (unreleasedResult.status === 'fulfilled' && unreleasedResult.value.length > 0) {
        setUnreleasedAnime(unreleasedResult.value);
        allToRegister.push(...unreleasedResult.value);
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

  useEffect(() => {
    const controller = new AbortController();
    fetchTenraiUpcomingEntries(controller.signal)
      .then((entries) => {
        if (controller.signal.aborted) return;
        setTenraiUpcoming(entries);
        if (entries.length > 0) registerEntries(entries);
      })
      .catch(() => {
        if (!controller.signal.aborted) setTenraiUpcoming([]);
      });
    return () => controller.abort();
  }, [registerEntries]);

  const comingSoonEntries = useMemo(() => {
    const combined = [...tenraiUpcoming, ...unreleasedAnime];
    const seenIds = new Set<string>();
    const seenMalIds = new Set<number>();
    return combined.filter((entry) => {
      if (seenIds.has(entry.id) || (entry.malId && seenMalIds.has(entry.malId))) return false;
      seenIds.add(entry.id);
      if (entry.malId) seenMalIds.add(entry.malId);
      return true;
    });
  }, [tenraiUpcoming, unreleasedAnime]);

  // Curated hero deck — banners first, then heroUrl fallbacks, then ALL_ANIME_LIST fallback
  const heroItems = useMemo(() => {
    const source =
      anikuraTrending.length > 0
        ? anikuraTrending
        : heroAnime.length > 0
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
    const pool = preferMainSeriesHeroItems(
      [...withBanner, ...withHero, ...withPoster, ...source]
    ).slice(0, 12);
    const fallback = preferMainSeriesHeroItems(ALL_ANIME_LIST);
    return pool.length > 0
      ? pool.slice(0, Math.min(7, pool.length))
      : fallback.slice(0, 5);
  }, [anikuraTrending, heroAnime, trendingAnime]);

  const safeHeroIndex =
    heroItems.length > 0 ? currentHeroIndex % heroItems.length : 0;
  const activeAnime = heroItems[safeHeroIndex];

  const handleHeroSwipe = (direction: 'next' | 'prev') => {
    if (heroItems.length <= 1) return;
    setCurrentHeroIndex((prev) =>
      getNextHeroIndex(prev, heroItems.length, direction)
    );
  };

  const homeArtworkRequest = useMemo<ArtworkResolveRequest | null>(() => {
    if (!activeAnime?.id) return null;
    const numericId = Number(activeAnime.id);
    const selectedMediaType = normalizeMediaType(activeAnime.mediaFormat || activeAnime.rawFormat);
    return {
      selectedAnimeId: activeAnime.id,
      selectedSeasonNumber: 1,
      selectedMediaType,
      tmdbId: activeAnime.tmdbId,
      kitsuId: activeAnime.kitsuId,
      malId: activeAnime.malId,
      anilistId:
        activeAnime.anilistId ||
        (Number.isSafeInteger(numericId) && numericId > 0 ? numericId : undefined),
      anikuraId: activeAnime.anikuraId,
      format: activeAnime.mediaFormat || activeAnime.rawFormat,
      title: activeAnime.title,
      nativeTitle: activeAnime.nativeTitle,
      year: activeAnime.releaseYear,
    };
  }, [
    activeAnime?.id,
    activeAnime?.tmdbId,
    activeAnime?.kitsuId,
    activeAnime?.malId,
    activeAnime?.anilistId,
    activeAnime?.anikuraId,
    activeAnime?.mediaFormat,
    activeAnime?.rawFormat,
    activeAnime?.title,
    activeAnime?.nativeTitle,
    activeAnime?.releaseYear,
  ]);
  const resolvedHomeArtwork = useResolvedArtwork(homeArtworkRequest);

  // Match Detail page hero art: fetch the same TMDB season/movie poster Detail uses.
  useEffect(() => {
    if (!activeAnime?.id) {
      setDetailMatchPosterUrl('');
      setDetailMatchLogoUrl('');
      return;
    }
    const controller = new AbortController();
    setDetailMatchPosterUrl('');
    setDetailMatchLogoUrl('');
    const numericId = Number(activeAnime.id);
    const mediaType =
      String(activeAnime.mediaFormat || activeAnime.rawFormat || 'TV').toUpperCase() === 'MOVIE'
        ? 'movie'
        : 'tv';
    void fetchTmdbDetailArtwork({
      mediaType,
      tmdbId: activeAnime.tmdbId,
      kitsuId: activeAnime.kitsuId,
      malId: activeAnime.malId,
      anilistId:
        activeAnime.anilistId ||
        (Number.isSafeInteger(numericId) && numericId > 0 ? numericId : undefined),
      anikuraId: activeAnime.anikuraId,
      title: activeAnime.title,
      nativeTitle: activeAnime.nativeTitle,
      year: activeAnime.releaseYear,
      format: activeAnime.mediaFormat || activeAnime.rawFormat,
      seasonNumber: mediaType === 'tv' ? 1 : undefined,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || !result || !result.ok) return;
      const poster = typeof result.posterUrl === 'string' ? result.posterUrl.trim() : '';
      if (poster) setDetailMatchPosterUrl(poster);
      const logo = typeof result.logoUrl === 'string' ? result.logoUrl.trim() : '';
      if (logo) setDetailMatchLogoUrl(logo);
    });
    return () => controller.abort();
  }, [
    activeAnime?.id,
    activeAnime?.tmdbId,
    activeAnime?.malId,
    activeAnime?.anilistId,
    activeAnime?.kitsuId,
    activeAnime?.anikuraId,
    activeAnime?.title,
    activeAnime?.mediaFormat,
    activeAnime?.rawFormat,
  ]);


  // Fetch clear transparent logo & backdrop for active hero item
  useEffect(() => {
    if (!activeAnime?.id) {
      setAioHeroMeta(null);
      setAnikuraHeroMeta(null);
      setAioHeroResolved(true);
      return;
    }
    const controller = new AbortController();
    setAioHeroMeta(null);
    setAnikuraHeroMeta(null);
    setAioHeroResolved(false);
    setAioHeroLogoFailed(false);

    fetchMergedAnimeMetadata(activeAnime, { signal: controller.signal })
      .then(({ anikura, aioMeta, anime: mergedAnime }) => {
        if (controller.signal.aborted) return;
        setAnikuraHeroMeta(anikura);
        setAioHeroMeta(aioMeta);
        registerEntries([mergedAnime]);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAnikuraHeroMeta(null);
          setAioHeroMeta(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setAioHeroResolved(true);
      });

    return () => controller.abort();
  }, [activeAnime?.id, activeAnime?.title, activeAnime?.mediaFormat, activeAnime?.anilistId, activeAnime?.malId, activeAnime?.kitsuId, activeAnime?.tmdbId, registerEntries]);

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
  const posterUrl =
    activeAnime?.anikuraPoster || anikuraHeroMeta?.poster || activeAnime?.posterUrl || aioHeroMeta?.poster || '';
  // Home hero only: clean clearlogo (reject promo composites) + highest-res backdrop.
  // Same TMDB clearlogo Detail page uses (season-artwork logoUrl).
  const effectiveHeroLogoUrl = pickHomeHeroLogoUrl({
    tmdbLogo: detailMatchLogoUrl || resolvedHomeArtwork.logoUrl,
    aioLogo,
    posterUrl,
    anime: activeAnime,
  });

  const effectiveHeroBackdropUrl = pickHomeHeroBackdropUrl({
    tmdbPoster: detailMatchPosterUrl || resolvedHomeArtwork.posterUrl,
    tmdbHero: resolvedHomeArtwork.heroUrl,
    anikuraBanner: anikuraHeroMeta?.banner || activeAnime?.anikuraBanner,
    aioBackground: aioHeroMeta?.background,
    bannerImage: activeAnime?.bannerImage,
    heroUrl: activeAnime?.heroUrl,
    posterUrl: toHighestResImageUrl(posterUrl) || posterUrl,
  });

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
    <div className="relative isolate min-h-screen bg-[#0A0A0A] pb-16 text-white">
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
        logoAspectRatio={resolvedHomeArtwork.logoAspectRatio}
        aioHeroResolved={aioHeroResolved && !resolvedHomeArtwork.isLoading}
        isLoadingTrending={isLoadingTrending}
        onSelectIndex={setCurrentHeroIndex}
        onSwipe={handleHeroSwipe}
        onPauseChange={setIsHeroPaused}
        onLogoError={() => {
          if (resolvedHomeArtwork.logoUrl) resolvedHomeArtwork.reportLogoError();
          else setAioHeroLogoFailed(true);
        }}
        onRetryCatalog={reloadTrending}
      />

      <main className="relative z-10 mx-auto mt-6 max-w-7xl space-y-9 sm:mt-8 sm:space-y-11">
        <HomeContinueWatchingCarousel />

        {comingSoonEntries.length > 0 && (
          <HomePosterCarousel
            id="heading-coming-soon"
            title="Coming Soon"
            to="/schedule"
            items={comingSoonEntries}
          />
        )}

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
