import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Film, Tv } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { fetchGenreCategoryShowcase } from '../api/anilist';
import { fetchAioMeta } from '../api/aioMeta';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText } from '../components/AnimeTitleText';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { HeroTitle } from '../components/HeroTitle';
import {
  buildGenrePageSections,
  findGenreCategory,
  formatChartGenres,
  formatFeaturedCardMeta,
  formatStandardCardMeta,
} from '../utils/genreData';
import { ALL_ANIME_LIST, type AnimeEntry } from '../data/mockData';

const rowVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: (custom: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.36,
      delay: Math.min(custom * 0.08, 0.32),
      ease: [0.16, 1, 0.3, 1] as const,
      staggerChildren: 0.04,
      delayChildren: Math.min(custom * 0.06, 0.24),
    },
  }),
};

const cardVariants = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const },
  },
};

function FeaturedGenreCard({ anime }: { anime: AnimeEntry }) {
  const { settings } = useAppState();
  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const [logoUrl, setLogoUrl] = useState<string | null>(anime.logoUrl || null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLogoUrl(anime.logoUrl || null);
    setLogoFailed(false);

    if (!anime.logoUrl) {
      fetchAioMeta(anime.id, {
        title: anime.title,
        type: anime.mediaFormat === 'MOVIE' ? 'movie' : 'series',
        signal: controller.signal,
      })
        .then((meta) => {
          if (controller.signal.aborted) return;
          const candidate = meta?.logo?.trim();
          if (candidate && candidate !== anime.posterUrl) {
            setLogoUrl(candidate);
          }
        })
        .catch(() => {
          // Display typography fallback renders cleanly via HeroTitle
        });
    }

    return () => controller.abort();
  }, [anime.id, anime.title, anime.mediaFormat, anime.posterUrl, anime.logoUrl]);

  const metaLine = formatFeaturedCardMeta(anime);
  const synopsis = anime.synopsis?.trim() || `${displayTitle} is trending now.`;
  const isMovie = anime.mediaFormat === 'MOVIE';

  return (
    <motion.div
      variants={cardVariants}
      className="w-[80vw] max-w-[400px] shrink-0 snap-start sm:w-[350px] lg:w-[390px]"
    >
      <Link
        to={`/anime/${anime.id}`}
        state={{ anime }}
        aria-label={`${displayTitle} — ${metaLine}`}
        className="group relative block aspect-[2/3] w-full overflow-hidden rounded-[22px] border border-white/12 bg-zinc-900 shadow-[0_20px_48px_rgba(0,0,0,0.7)] transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:rounded-[26px]"
      >
        <ArtworkDisplay
          imageUrl={anime.posterUrl || anime.heroUrl || anime.bannerImage}
          alt={displayTitle}
          anime={anime}
          artTheme={anime.artTheme}
          variant="poster"
          className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />

        {/* Deep atmospheric bottom scrim for crisp logo & synopsis contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/82 via-42% to-transparent"
        />

        <div className="absolute right-5 bottom-5 left-5 z-10 flex flex-col items-start text-left sm:right-6 sm:bottom-6 sm:left-6">
          {/* Transparent Logo / Typographic Title */}
          <div className="w-full">
            <HeroTitle
              title={displayTitle}
              logoUrl={!logoFailed ? logoUrl : null}
              mediaFormat={anime.mediaFormat || anime.rawFormat}
              align="left"
              maxHeightClassName="max-h-[54px] sm:max-h-[64px]"
              textClassName="text-3xl sm:text-4xl"
              onLogoError={() => setLogoFailed(true)}
            />
          </div>

          {/* Unboxed Apple TV Metadata Line (e.g. TV Show · Romance · Drama) */}
          <div className="mt-2.5 flex items-center gap-2 text-[13px] font-bold tracking-tight text-white/95 sm:text-sm">
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/16 text-white"
            >
              {isMovie ? <Film className="h-3 w-3" /> : <Tv className="h-3 w-3" />}
            </span>
            <span className="truncate">{metaLine}</span>
          </div>

          {/* Concise Synopsis */}
          <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug font-medium text-gray-400 sm:text-sm">
            {synopsis}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

export function GenrePage() {
  const { genreName, genre } = useParams<{ genreName?: string; genre?: string }>();
  const rawGenreParam = genreName ?? genre;
  const navigate = useNavigate();
  const { trendingAnime, catalogMap, registerEntries, settings } = useAppState();
  const catalogMapRef = useRef(catalogMap);
  catalogMapRef.current = catalogMap;

  const genreCategory = useMemo(
    () => findGenreCategory(rawGenreParam),
    [rawGenreParam]
  );

  const [isLoading, setIsLoading] = useState(true);
  const [popularList, setPopularList] = useState<AnimeEntry[]>([]);
  const [trendingList, setTrendingList] = useState<AnimeEntry[]>([]);
  const [recentList, setRecentList] = useState<AnimeEntry[]>([]);

  const localFallback = useMemo(() => {
    const q = genreCategory.queryGenre.toLowerCase();
    const combinedPool = [
      ...trendingAnime,
      ...Object.values(catalogMapRef.current),
      ...ALL_ANIME_LIST,
    ];
    const seen = new Set<string>();
    const matches: AnimeEntry[] = [];
    for (const item of combinedPool) {
      if (!item?.id || seen.has(item.id)) continue;
      const isMatch =
        q === 'all' ||
        item.genre?.toLowerCase() === q ||
        item.genres?.some((g) => g.toLowerCase() === q);
      if (isMatch) {
        seen.add(item.id);
        matches.push(item);
      }
    }
    return matches.length > 0 ? matches : combinedPool.slice(0, 12);
  }, [genreCategory.queryGenre, trendingAnime]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setPopularList([]);
    setTrendingList([]);
    setRecentList([]);

    async function loadGenrePageData() {
      try {
        const res = await fetchGenreCategoryShowcase(
          genreCategory.queryGenre,
          20,
          controller.signal
        );
        if (controller.signal.aborted) return;

        const allEntries = [...res.popular, ...res.trending, ...res.recent];
        if (allEntries.length > 0) {
          registerEntries(allEntries);
        }

        setPopularList(res.popular);
        setTrendingList(res.trending);
        setRecentList(res.recent);
      } catch {
        // Fallback smoothly to local catalog pool when offline or rate-limited
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadGenrePageData();

    return () => {
      controller.abort();
    };
  }, [genreCategory.queryGenre, registerEntries]);

  const sections = useMemo(
    () =>
      buildGenrePageSections({
        popular: popularList,
        trending: trendingList,
        recent: recentList,
        localFallback,
      }),
    [popularList, trendingList, recentList, localFallback]
  );

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/browse');
    }
  };

  return (
    <div className="relative isolate min-h-screen bg-black pb-28 text-white">
      {/* 1. Sticky Translucent Glassmorphism Top Bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-white/10 bg-black/75 px-4 backdrop-blur-2xl sm:px-8">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/12 text-white shadow-lg transition-transform duration-150 hover:bg-white/20 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
        </button>

        <h1 className="truncate px-3 text-center text-[17px] font-bold tracking-tight text-white sm:text-lg">
          {genreCategory.name}
        </h1>

        <div className="h-11 w-11 shrink-0" aria-hidden="true" />
      </header>

      {/* 2. Full-Width Hero Banner with Centered Bold Category Title */}
      <section aria-label={`${genreCategory.name} Hero`} className="relative w-full">
        <div className="relative h-[172px] w-full overflow-hidden bg-zinc-950 sm:h-[260px] md:h-[320px]">
          <ArtworkDisplay
            imageUrl={
              sections.heroItem?.bannerImage ||
              sections.heroItem?.heroUrl ||
              sections.heroItem?.posterUrl
            }
            alt={genreCategory.name}
            anime={sections.heroItem ?? undefined}
            artTheme={sections.heroItem?.artTheme}
            variant="hero"
            className="h-full w-full object-cover object-center"
          />

          {/* Multi-stop gradient overlay for strong centered title contrast */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 bg-gradient-to-b ${genreCategory.gradientClass} opacity-45 mix-blend-multiply`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/40 to-black"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 flex items-center justify-center px-6"
          >
            <h2 className="max-w-3xl text-center text-4xl font-black tracking-tight text-white text-balance drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] sm:text-5xl md:text-6xl">
              {genreCategory.name}
            </h2>
          </motion.div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-10 pt-5 sm:space-y-12 sm:pt-7">
        {/* 3. Featured {Genre} — Tall ~80% Viewport Width Cards */}
        <motion.section
          key={`featured-${genreCategory.slug}`}
          variants={rowVariants}
          initial="hidden"
          animate="visible"
          custom={0}
          aria-labelledby="genre-featured-heading"
        >
          <div className="px-4 sm:px-8">
            <h2
              id="genre-featured-heading"
              className="mb-3.5 text-[23px] leading-tight font-extrabold tracking-tight text-white sm:text-3xl"
            >
              Featured {genreCategory.name}
            </h2>
          </div>

          {isLoading && sections.featured.length === 0 ? (
            <div className="scrollbar-hide flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:px-8">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={`skeleton-feat-${i}`}
                  className="aspect-[2/3] w-[80vw] max-w-[400px] shrink-0 snap-start animate-pulse rounded-[22px] bg-zinc-900 sm:w-[350px]"
                />
              ))}
            </div>
          ) : (
            <div className="scrollbar-hide flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:px-8">
              {sections.featured.map((anime) => (
                <FeaturedGenreCard key={`feat-${anime.id}`} anime={anime} />
              ))}
            </div>
          )}
        </motion.section>

        {/* 4. Top Charts: {Genre} — Numbered Vertical Posters */}
        <motion.section
          key={`charts-${genreCategory.slug}`}
          variants={rowVariants}
          initial="hidden"
          animate="visible"
          custom={1}
          aria-labelledby="genre-charts-heading"
        >
          <div className="px-4 sm:px-8">
            <div className="mb-3.5 inline-flex items-center gap-1">
              <h2
                id="genre-charts-heading"
                className="text-[21px] font-extrabold tracking-tight text-white sm:text-2xl"
              >
                Top Charts: {genreCategory.name}
              </h2>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-gray-400"
                aria-hidden="true"
              />
            </div>
          </div>

          {isLoading && sections.topCharts.length === 0 ? (
            <div className="scrollbar-hide flex snap-x gap-3.5 overflow-x-auto scroll-smooth px-4 pb-2 sm:px-8">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={`skeleton-chart-${i}`}
                  className="aspect-[2/3] w-[144px] shrink-0 animate-pulse rounded-2xl bg-zinc-900 sm:w-[172px]"
                />
              ))}
            </div>
          ) : (
            <div className="scrollbar-hide flex snap-x gap-3.5 overflow-x-auto scroll-smooth px-4 pb-2 sm:gap-4 sm:px-8">
              {sections.topCharts.map((item, idx) => {
                const rank = idx + 1;
                const genreTag = formatChartGenres(item, genreCategory.name);
                return (
                  <motion.div
                    key={`chart-${item.id}`}
                    variants={cardVariants}
                    className="w-[144px] shrink-0 snap-start sm:w-[172px]"
                  >
                    <Link
                      to={`/anime/${item.id}`}
                      state={{ anime: item }}
                      aria-label={`#${rank} ${getAnimeDisplayTitle(item, settings.titleLanguage)} — ${genreTag}`}
                      className="group block transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-xl transition-colors duration-200 group-hover:border-white/25">
                        <ArtworkDisplay
                          imageUrl={item.posterUrl}
                          alt={item.title}
                          anime={item}
                          artTheme={item.artTheme}
                          variant="poster"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />

                        {/* Left-side contrast radial scrim + Massive White Chart Rank */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 left-0 h-24 w-24 bg-[radial-gradient(circle_at_top_left,rgba(0,0,0,0.72),transparent_72%)]"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1.5 left-2.5 z-10 text-[44px] leading-none font-black tracking-tighter text-white tabular-nums drop-shadow-[0_4px_16px_rgba(0,0,0,0.92)] sm:text-[52px]"
                        >
                          {rank}
                        </span>

                        {/* Subtle bottom gradient inside poster for crisp title */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/50 to-transparent"
                        />
                        <p className="absolute right-2.5 bottom-2.5 left-2.5 z-10 truncate text-center text-[12px] font-bold tracking-tight text-white drop-shadow">
                          <AnimeTitleText anime={item} />
                        </p>
                      </div>

                      {/* Genre tags below poster */}
                      <p className="mt-2 truncate text-center text-xs font-medium text-gray-400">
                        {genreTag}
                      </p>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )}
        </motion.section>

        {/* 5A. Standard Carousel: Trending {Genre} */}
        <motion.section
          key={`trending-${genreCategory.slug}`}
          variants={rowVariants}
          initial="hidden"
          animate="visible"
          custom={2}
          aria-labelledby="genre-trending-heading"
        >
          <div className="px-4 sm:px-8">
            <div className="mb-3.5 inline-flex items-center gap-1">
              <h2
                id="genre-trending-heading"
                className="text-[21px] font-extrabold tracking-tight text-white sm:text-2xl"
              >
                Trending {genreCategory.name}
              </h2>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-gray-400"
                aria-hidden="true"
              />
            </div>
          </div>

          {isLoading && sections.trending.length === 0 ? (
            <div className="scrollbar-hide flex snap-x gap-3.5 overflow-x-auto scroll-smooth px-4 pb-2 sm:px-8">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={`skeleton-trend-${i}`}
                  className="aspect-[2/3] w-[140px] shrink-0 animate-pulse rounded-2xl bg-zinc-900 sm:w-[168px]"
                />
              ))}
            </div>
          ) : (
            <div className="scrollbar-hide flex snap-x gap-3.5 overflow-x-auto scroll-smooth px-4 pb-2 sm:gap-4 sm:px-8">
              {sections.trending.map((item) => (
                <motion.div
                  key={`trend-${item.id}`}
                  variants={cardVariants}
                  className="w-[140px] shrink-0 snap-start sm:w-[168px]"
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    aria-label={getAnimeDisplayTitle(item, settings.titleLanguage)}
                    className="group block transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-lg transition-colors duration-200 group-hover:border-white/25">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <p className="mt-2 truncate text-[13px] font-bold tracking-tight text-white group-hover:text-[#0A84FF] sm:text-sm">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="truncate text-xs text-gray-400">
                      {formatStandardCardMeta(item)}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>

        {/* 5B. Standard Carousel: Recently Added */}
        <motion.section
          key={`recent-${genreCategory.slug}`}
          variants={rowVariants}
          initial="hidden"
          animate="visible"
          custom={3}
          aria-labelledby="genre-recent-heading"
        >
          <div className="px-4 sm:px-8">
            <div className="mb-3.5 inline-flex items-center gap-1">
              <h2
                id="genre-recent-heading"
                className="text-[21px] font-extrabold tracking-tight text-white sm:text-2xl"
              >
                Recently Added
              </h2>
              <ChevronRight
                className="h-5 w-5 stroke-[2.5] text-gray-400"
                aria-hidden="true"
              />
            </div>
          </div>

          {isLoading && sections.recentlyAdded.length === 0 ? (
            <div className="scrollbar-hide flex snap-x gap-3.5 overflow-x-auto scroll-smooth px-4 pb-2 sm:px-8">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={`skeleton-recent-${i}`}
                  className="aspect-[2/3] w-[140px] shrink-0 animate-pulse rounded-2xl bg-zinc-900 sm:w-[168px]"
                />
              ))}
            </div>
          ) : (
            <div className="scrollbar-hide flex snap-x gap-3.5 overflow-x-auto scroll-smooth px-4 pb-2 sm:gap-4 sm:px-8">
              {sections.recentlyAdded.map((item) => (
                <motion.div
                  key={`recent-${item.id}`}
                  variants={cardVariants}
                  className="w-[140px] shrink-0 snap-start sm:w-[168px]"
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    aria-label={getAnimeDisplayTitle(item, settings.titleLanguage)}
                    className="group block transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-lg transition-colors duration-200 group-hover:border-white/25">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <p className="mt-2 truncate text-[13px] font-bold tracking-tight text-white group-hover:text-[#0A84FF] sm:text-sm">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="truncate text-xs text-gray-400">
                      {formatStandardCardMeta(item)}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </motion.section>
      </main>
    </div>
  );
}
