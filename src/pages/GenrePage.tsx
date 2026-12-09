import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Info,
  Volume2,
  VolumeX,
  Sparkles,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { browseAniListAnime } from '../api/anilist';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { HeroTitle } from '../components/HeroTitle';
import { findGenreCategory, deduplicateAnimeShelves } from '../utils/genreData';
import type { AnimeEntry } from '../data/mockData';

export function GenrePage() {
  const { genre: rawGenre } = useParams<{ genre: string }>();
  const navigate = useNavigate();
  const { trendingAnime, catalogMap, registerEntries, openPlayer } = useAppState();
  const catalogMapRef = useRef(catalogMap);
  catalogMapRef.current = catalogMap;

  const genreCategory = useMemo(() => {
    return findGenreCategory(rawGenre);
  }, [rawGenre]);

  const [isLoading, setIsLoading] = useState(true);
  const [popularAnime, setPopularAnime] = useState<AnimeEntry[]>([]);
  const [topRatedAnime, setTopRatedAnime] = useState<AnimeEntry[]>([]);
  const [moviesAnime, setMoviesAnime] = useState<AnimeEntry[]>([]);
  const [isMuted, setIsMuted] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);

    const targetQueryGenre = genreCategory.queryGenre;

    // Filter local catalog & trending for instant feedback
    const localMatches = trendingAnime.filter((a) => {
      if (targetQueryGenre === 'All') return true;
      return (
        a.genre?.toLowerCase() === targetQueryGenre.toLowerCase() ||
        a.genres?.some((g) => g.toLowerCase() === targetQueryGenre.toLowerCase())
      );
    });

    // Fetch from AniList for comprehensive real anime
    async function loadGenreContent() {
      try {
        const [popRes, topRes, movieRes] = await Promise.allSettled([
          browseAniListAnime(
            {
              genre: targetQueryGenre !== 'All' ? targetQueryGenre : undefined,
              sort: 'POPULARITY',
              perPage: 20,
            },
            controller.signal
          ),
          browseAniListAnime(
            {
              genre: targetQueryGenre !== 'All' ? targetQueryGenre : undefined,
              sort: 'SCORE',
              perPage: 20,
            },
            controller.signal
          ),
          browseAniListAnime(
            {
              genre: targetQueryGenre !== 'All' ? targetQueryGenre : undefined,
              format: 'MOVIE',
              perPage: 16,
            },
            controller.signal
          ),
        ]);

        if (controller.signal.aborted) return;

        const popList = popRes.status === 'fulfilled' && popRes.value.length > 0
          ? popRes.value
          : localMatches.slice(0, 15);
        const topList = topRes.status === 'fulfilled' && topRes.value.length > 0
          ? topRes.value
          : localMatches.filter((a) => (a.averageScore || 0) >= 80);
        const movieList = movieRes.status === 'fulfilled' && movieRes.value.length > 0
          ? movieRes.value
          : localMatches.filter((a) => a.mediaFormat === 'MOVIE');

        const allToRegister = [...popList, ...topList, ...movieList];
        if (allToRegister.length > 0) {
          registerEntries(allToRegister);
        }

        const { shelf1, shelf2 } = deduplicateAnimeShelves(popList, topList, 15, 15);

        setPopularAnime(shelf1.length > 0 ? shelf1 : localMatches.slice(0, 12));
        setTopRatedAnime(shelf2.length > 0 ? shelf2 : localMatches.slice(4, 16));
        setMoviesAnime(
          movieList.length > 0
            ? movieList
            : Object.values(catalogMapRef.current).filter((a) => a.mediaFormat === 'MOVIE').slice(0, 10)
        );
      } catch {
        if (!controller.signal.aborted) {
          setPopularAnime(localMatches.slice(0, 12));
          setTopRatedAnime(localMatches.slice(4, 16));
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadGenreContent();

    return () => {
      controller.abort();
    };
  }, [genreCategory, trendingAnime, registerEntries]);

  // Featured title is the #1 anime in that category (Image 2 1-to-1)
  const featuredAnime = useMemo(() => {
    return popularAnime[0] || trendingAnime[0];
  }, [popularAnime, trendingAnime]);

  return (
    <div className="min-h-screen bg-black pb-28 text-white">
      {/* Top Navigation Bar with Back Button & Centered Title (Image 2 & 3 1-to-1) */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 bg-black/85 px-4 backdrop-blur-2xl sm:px-8">
        <button
          type="button"
          onClick={() =>
            window.history.length > 1 ? navigate(-1) : navigate('/browse')
          }
          aria-label="Go Back"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white shadow-md transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
        </button>

        <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">
          {genreCategory.name}
        </h1>

        <div className="w-10" aria-hidden="true" />
      </header>

      {/* Cinematic Top Header Banner (Image 2 1-to-1) */}
      <div className="relative overflow-hidden pt-4 pb-6 sm:pt-6 sm:pb-8">
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-b ${genreCategory.gradientClass} opacity-60 blur-3xl`}
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-2 w-2 rounded-full"
              style={{ backgroundColor: genreCategory.accentColor }}
              aria-hidden="true"
            />
            <span className="text-xs font-bold uppercase tracking-widest text-white/60">
              Genre Collection
            </span>
          </div>
          <h2 className="mt-1 text-3xl font-black tracking-tight text-white drop-shadow-md sm:text-4xl md:text-5xl">
            {genreCategory.name}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm font-medium text-white/70 sm:text-base">
            {genreCategory.tagline}
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-7xl space-y-10 px-4 sm:px-8">
        {/* Featured Hero Banner Card (Image 2 1-to-1) */}
        {featuredAnime && (
          <section aria-labelledby="genre-featured-heading">
            <h3 id="genre-featured-heading" className="sr-only">
              Featured {genreCategory.name} Anime
            </h3>

            <div className="group relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-white/12 bg-zinc-900 shadow-2xl transition-all duration-300 hover:border-white/25 sm:aspect-[21/9]">
              {/* Background Art */}
              <ArtworkDisplay
                imageUrl={
                  featuredAnime.bannerImage ||
                  featuredAnime.heroUrl ||
                  featuredAnime.posterUrl
                }
                alt={featuredAnime.title}
                artTheme={featuredAnime.artTheme}
                variant="hero"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />

              {/* Ambient Dark Gradient Overlays */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-black/80 via-transparent to-transparent"
              />

              {/* Top Right Sound / Mute Indicator (Image 2) */}
              <div className="absolute top-4 right-4 z-10 sm:top-6 sm:right-6">
                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition-transform hover:scale-110 active:scale-95"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Bottom Card Content (Image 2 1-to-1) */}
              <div className="absolute right-4 bottom-4 left-4 z-10 flex flex-col items-start gap-2.5 sm:right-8 sm:bottom-8 sm:left-8 sm:gap-3.5">
                {/* Badge (e.g. New / Top Ranked) */}
                <span className="inline-flex items-center gap-1.5 rounded-md bg-white/20 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md">
                  <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  New
                </span>

                {/* Anime Title or Logo */}
                <div className="max-w-xl text-left">
                  <HeroTitle
                    title={featuredAnime.title}
                    logoUrl={featuredAnime.logoUrl}
                    align="left"
                    maxHeightClassName="max-h-[60px] sm:max-h-[90px]"
                    textClassName="text-2xl sm:text-4xl md:text-5xl"
                  />
                </div>

                {/* Metadata Line: Movie/Series · Anime · Genre (Image 2) */}
                <p className="text-xs font-bold text-white/80 sm:text-sm">
                  {featuredAnime.mediaFormat === 'MOVIE' ? 'Movie' : 'Series'} • Anime • {genreCategory.name}
                </p>

                {/* Call-to-action buttons */}
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openPlayer(featuredAnime.id, 1, 1)}
                    className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-black shadow-lg transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <Play className="h-4 w-4 fill-black" aria-hidden="true" />
                    <span>Play</span>
                  </button>

                  <Link
                    to={`/anime/${featuredAnime.id}`}
                    state={{ anime: featuredAnime }}
                    className="flex min-h-[44px] items-center gap-2 rounded-full bg-white/20 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-md transition-transform hover:bg-white/30 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <Info className="h-4 w-4" aria-hidden="true" />
                    <span>Details</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Shelf 1: Popular {Genre} (Image 3 1-to-1) */}
        <section aria-labelledby="shelf-popular-heading">
          <div className="mb-3.5 flex items-center justify-between">
            <h3
              id="shelf-popular-heading"
              className="group inline-flex items-center gap-1.5 text-xl font-extrabold tracking-tight text-white transition-colors hover:text-[#0A84FF] sm:text-2xl"
            >
              <span>Popular {genreCategory.name}</span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-white/50 transition-transform group-hover:translate-x-1 group-hover:text-white"
                aria-hidden="true"
              />
            </h3>
          </div>

          {isLoading && popularAnime.length === 0 ? (
            <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-hide sm:gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={`skeleton-pop-${i}`}
                  className="aspect-[2/3] w-[140px] shrink-0 animate-pulse rounded-2xl bg-zinc-800 sm:w-[170px]"
                />
              ))}
            </div>
          ) : (
            <div className="flex gap-3.5 overflow-x-auto pb-4 scrollbar-hide sm:gap-4">
              {popularAnime.map((item) => (
                <motion.div
                  key={`pop-${item.id}`}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="w-[140px] shrink-0 sm:w-[175px]"
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    aria-label={item.title}
                    className="group block"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-xl transition-shadow duration-300 group-hover:border-white/30 group-hover:shadow-2xl">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-2 truncate text-sm font-bold text-white/90 group-hover:text-[#0A84FF]">
                      {item.title}
                    </p>
                    <p className="text-xs text-white/50">
                      {item.releaseYear || '2025'} · {item.mediaFormat === 'MOVIE' ? 'Movie' : 'Series'}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Shelf 2: Watch with Your Family / Top Rated (Image 3 1-to-1) */}
        <section aria-labelledby="shelf-top-heading">
          <div className="mb-3.5 flex items-center justify-between">
            <h3
              id="shelf-top-heading"
              className="group inline-flex items-center gap-1.5 text-xl font-extrabold tracking-tight text-white transition-colors hover:text-[#0A84FF] sm:text-2xl"
            >
              <span>
                {genreCategory.slug === 'kids-family'
                  ? 'Watch with Your Family'
                  : `Top Rated ${genreCategory.name}`}
              </span>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-white/50 transition-transform group-hover:translate-x-1 group-hover:text-white"
                aria-hidden="true"
              />
            </h3>
          </div>

          {isLoading && topRatedAnime.length === 0 ? (
            <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-hide sm:gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={`skeleton-top-${i}`}
                  className="aspect-[2/3] w-[140px] shrink-0 animate-pulse rounded-2xl bg-zinc-800 sm:w-[170px]"
                />
              ))}
            </div>
          ) : (
            <div className="flex gap-3.5 overflow-x-auto pb-4 scrollbar-hide sm:gap-4">
              {topRatedAnime.map((item) => (
                <motion.div
                  key={`top-${item.id}`}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="w-[140px] shrink-0 sm:w-[175px]"
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    aria-label={item.title}
                    className="group block"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-xl transition-shadow duration-300 group-hover:border-white/30 group-hover:shadow-2xl">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-2 truncate text-sm font-bold text-white/90 group-hover:text-[#0A84FF]">
                      {item.title}
                    </p>
                    <p className="text-xs text-white/50">
                      ★ {item.averageScore ? `${Math.round(item.averageScore)}%` : 'Recommended'}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Shelf 3: Movies / Fan Favorites (Image 3 1-to-1) */}
        {moviesAnime.length > 0 && (
          <section aria-labelledby="shelf-movies-heading">
            <div className="mb-3.5 flex items-center justify-between">
              <h3
                id="shelf-movies-heading"
                className="group inline-flex items-center gap-1.5 text-xl font-extrabold tracking-tight text-white transition-colors hover:text-[#0A84FF] sm:text-2xl"
              >
                <span>{genreCategory.name} Movies</span>
                <ChevronRight
                  className="h-5 w-5 stroke-[2.5] text-white/50 transition-transform group-hover:translate-x-1 group-hover:text-white"
                  aria-hidden="true"
                />
              </h3>
            </div>

            <div className="flex gap-3.5 overflow-x-auto pb-4 scrollbar-hide sm:gap-4">
              {moviesAnime.map((item) => (
                <motion.div
                  key={`mov-${item.id}`}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="w-[140px] shrink-0 sm:w-[175px]"
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    aria-label={item.title}
                    className="group block"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-xl transition-shadow duration-300 group-hover:border-white/30 group-hover:shadow-2xl">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-2 truncate text-sm font-bold text-white/90 group-hover:text-[#0A84FF]">
                      {item.title}
                    </p>
                    <p className="text-xs text-white/50">Feature Film</p>
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
