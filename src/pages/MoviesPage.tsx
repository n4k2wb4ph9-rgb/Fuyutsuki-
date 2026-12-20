import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Film, Play, Plus, Check } from 'lucide-react';
import { type AnimeEntry } from '../types/anime';
import { fetchAnimeMovies } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText } from '../components/AnimeTitleText';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { HeroTitle } from '../components/HeroTitle';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import { AmbientColorBackdrop } from '../components/AmbientColorBackdrop';
import { useAnimeTitleLogo } from '../hooks/useAnimeTitleLogo';

const MOVIE_GENRES = ['All', 'Action', 'Fantasy', 'Drama', 'Sci-Fi'] as const;

export function MoviesPage() {
  const {
    trendingAnime,
    registerEntries,
    isInLibrary,
    toggleLibrary,
    openPlayer,
    settings,
  } = useAppState();
  const [movies, setMovies] = useState<AnimeEntry[]>(() =>
    trendingAnime.filter((a) => a.mediaFormat === 'MOVIE' || a.genres.includes('Drama'))
  );
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    fetchAnimeMovies(15, controller.signal)
      .then((list) => {
        if (!mounted || list.length === 0) return;
        setMovies(list);
        registerEntries(list);
      })
      .catch(() => {
        // Keep fallback movie list
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [registerEntries]);

  const filteredMovies = useMemo(() => {
    const base = movies.length > 0 ? movies : trendingAnime;
    if (selectedGenre === 'All') return base;
    return base.filter(
      (item) => item.genres.includes(selectedGenre) || item.genre === selectedGenre
    );
  }, [movies, trendingAnime, selectedGenre]);

  const spotlight = filteredMovies[0];
  const tmdbSpotlightLogo = useAnimeTitleLogo(spotlight);

  const [aioSpotlight, setAioSpotlight] = useState<AioMetaData | null>(null);
  const [aioSpotlightResolved, setAioSpotlightResolved] = useState(false);
  const [aioSpotlightLogoFailed, setAioSpotlightLogoFailed] = useState(false);
  const [tmdbSpotlightLogoFailed, setTmdbSpotlightLogoFailed] = useState(false);

  useEffect(() => {
    if (!spotlight?.id) {
      setAioSpotlight(null);
      setAioSpotlightResolved(true);
      return;
    }
    const controller = new AbortController();
    setAioSpotlight(null);
    setAioSpotlightResolved(false);
    setAioSpotlightLogoFailed(false);
    setTmdbSpotlightLogoFailed(false);
    fetchAioMeta(spotlight.id, {
      title: spotlight.title,
      type: 'movie',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioSpotlight(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioSpotlight(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAioSpotlightResolved(true);
      });
    return () => controller.abort();
  }, [spotlight?.id, spotlight?.title]);

  const spotlightPoster = spotlight?.posterUrl || aioSpotlight?.poster || '';
  const aioSpotlightLogoUrl =
    !aioSpotlightLogoFailed &&
    aioSpotlight?.logo &&
    aioSpotlight.logo.trim() &&
    aioSpotlight.logo.trim() !== spotlightPoster
      ? aioSpotlight.logo.trim()
      : '';
  const spotlightLogoUrl =
    (!tmdbSpotlightLogoFailed && tmdbSpotlightLogo) || aioSpotlightLogoUrl;
  const spotlightBackdropUrl =
    aioSpotlight?.background ||
    spotlight?.anikuraBanner ||
    spotlight?.bannerImage ||
    spotlight?.heroUrl ||
    spotlight?.posterUrl;
  const spotlightDisplayTitle = spotlight
    ? getAnimeDisplayTitle(spotlight, settings.titleLanguage)
    : '';

  return (
    <div className="relative isolate min-h-screen pb-16 text-white">
      <AmbientColorBackdrop
        enabled={settings.dynamicAmbientColors}
        imageUrl={spotlightBackdropUrl}
        fullPage={settings.fullPageAmbientColors}
        colorHex={spotlight?.coverColor || spotlight?.artTheme?.accent}
        intensity={settings.ambientColorIntensity}
        testId="movies-ambient-background"
      />
      <header className="mx-auto max-w-7xl pt-5 pr-5 pb-4 pl-[72px] sm:pt-6 sm:pr-8 min-[1400px]:pl-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Film className="h-7 w-7 text-gray-900 dark:text-white" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
              Movies
            </h1>
          </div>
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
            Theatrical Anime Cuts
          </span>
        </div>

        <div className="scrollbar-hide mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {MOVIE_GENRES.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <motion.button
                key={genre}
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setSelectedGenre(genre)}
                className={`min-h-[40px] shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                    : 'liquid-glass text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                }`}
              >
                {genre}
              </motion.button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {spotlight && (
          <section className="relative mb-8 min-h-[340px] overflow-hidden rounded-3xl border border-white/10 bg-[#1C1C1E] sm:min-h-[400px]">
            <ArtworkDisplay
              imageUrl={
                spotlightBackdropUrl ||
                spotlight.bannerImage ||
                spotlight.heroUrl ||
                spotlight.posterUrl
              }
              alt={spotlightDisplayTitle}
              anime={spotlight}
              artTheme={spotlight.artTheme}
              variant="hero"
              className="absolute inset-0"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/10" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
            <div className="player-dark-scope relative z-10 flex min-h-[340px] flex-col justify-end p-6 text-white sm:min-h-[400px] sm:p-8">
              <span className="liquid-glass mb-3 inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold text-white">
                Featured Film
              </span>
              <HeroTitle
                title={spotlightDisplayTitle}
                logoUrl={spotlightLogoUrl}
                mediaFormat="MOVIE"
                loading={!aioSpotlightResolved}
                align="left"
                maxHeightClassName="max-h-[72px] sm:max-h-[92px]"
                textClassName="text-2xl sm:text-4xl"
                onLogoError={() => {
                  if (tmdbSpotlightLogo && !tmdbSpotlightLogoFailed) setTmdbSpotlightLogoFailed(true);
                  else setAioSpotlightLogoFailed(true);
                }}
              />
              <p className="mt-2.5 max-w-xl line-clamp-2 text-sm text-gray-300">
                {spotlight.synopsis}
              </p>
              <div className="mt-5 flex items-center gap-3">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => openPlayer(spotlight.id, 1, 1)}
                  className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => toggleLibrary(spotlight.id, spotlightDisplayTitle)}
                  aria-label={
                    isInLibrary(spotlight.id)
                      ? `Remove ${spotlightDisplayTitle} from Library`
                      : `Add ${spotlightDisplayTitle} to Library`
                  }
                  className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
                >
                  {isInLibrary(spotlight.id) ? (
                    <Check className="h-5 w-5 text-[#0A84FF]" />
                  ) : (
                    <Plus className="h-5 w-5" />
                  )}
                </motion.button>
              </div>
            </div>
          </section>
        )}

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl dark:text-white">
              Popular Anime Films
            </h2>
            {isLoading && (
              <span className="text-xs text-gray-500">Loading Films…</span>
            )}
          </div>

          {isLoading && filteredMovies.length === 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[2/3] animate-pulse rounded-2xl bg-black/10 dark:bg-[#1C1C1E]"
                />
              ))}
            </div>
          ) : filteredMovies.length === 0 ? (
            <div className="liquid-glass-surface rounded-3xl p-10 text-center">
              <p className="text-base font-bold">No Films Found</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                Try selecting a different genre filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filteredMovies.map((item) => (
                <motion.div
                  key={item.id}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    className="block"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-black/10 bg-[#1C1C1E] dark:border-[#2C2C2E]">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        title={item.posterUrl ? undefined : item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                      />
                    </div>
                    <p className="mt-2 truncate text-sm font-bold tracking-tight text-gray-900 dark:text-white">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="truncate text-xs text-gray-600 dark:text-gray-400">
                      {item.genre} · {item.releaseYear}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
