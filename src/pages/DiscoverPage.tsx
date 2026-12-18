import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Compass, ChevronRight, Flame, Radio } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText } from '../components/AnimeTitleText';
import { fetchSimulcasts } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';

export function DiscoverPage() {
  const { trendingAnime, registerEntries, isLoadingTrending, reloadTrending } =
    useAppState();
  const [airingAnime, setAiringAnime] = useState<AnimeEntry[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetchSimulcasts(12, controller.signal)
      .then((list) => {
        if (list.length > 0) {
          setAiringAnime(list);
          registerEntries(list);
        }
      })
      .catch(() => {
        // Fallback
      });
    return () => controller.abort();
  }, [registerEntries]);

  const airingList =
    airingAnime.length > 0
      ? airingAnime
      : trendingAnime.filter((a) => a.status !== 'FINISHED').slice(0, 10);

  return (
    <div className="min-h-screen pb-16 text-left">
      <header className="mx-auto flex max-w-7xl items-center justify-between pt-5 pr-5 pb-6 pl-[72px] sm:pt-6 sm:pr-8 min-[1400px]:pl-8">
        <div>
          <div className="flex items-center gap-2.5">
            <Compass className="h-6 w-6 text-[#0A84FF]" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
              Discover
            </h1>
          </div>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Explore trending series and currently airing simulcasts.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-12 px-5 sm:px-8">
        {/* Hero Banner / Featured Shelf */}
        <section aria-labelledby="discover-trending">
          <div className="mb-4 flex items-center justify-between">
            <Link
              to="/browse"
              className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 hover:text-[#0A84FF] dark:text-white"
            >
              <Flame className="h-6 w-6 text-orange-400" />
              <h2 id="discover-trending">Trending Worldwide</h2>
              <ChevronRight className="h-5 w-5 text-gray-500 dark:text-gray-400" />
            </Link>
          </div>
          {isLoadingTrending && trendingAnime.length === 0 ? (
            <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[2/3] w-[160px] shrink-0 animate-pulse rounded-2xl bg-black/10 sm:w-[190px] dark:bg-[#1C1C1E]"
                />
              ))}
            </div>
          ) : trendingAnime.length === 0 ? (
            <div className="liquid-glass-surface rounded-3xl p-8 text-center">
              <p className="text-base font-bold">Could not load trending anime</p>
              <button
                type="button"
                onClick={reloadTrending}
                className="mt-4 rounded-full bg-[#0A84FF] px-5 py-2 text-xs font-bold text-white"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-2">
              {trendingAnime.map((item) => (
                <motion.div
                  key={`tr-${item.id}`}
                  whileHover={{ scale: 1.03 }}
                  className="w-[160px] shrink-0 sm:w-[190px]"
                >
                  <Link to={`/anime/${item.id}`} state={{ anime: item }}>
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-black/10 bg-[#1C1C1E] shadow-lg dark:border-[#2C2C2E]">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        title={item.posterUrl ? undefined : item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                      />
                    </div>
                    <p className="mt-2.5 truncate text-sm font-bold text-gray-900 dark:text-white">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="truncate text-xs text-gray-600 dark:text-gray-400">
                      {item.genre}
                      {typeof item.averageScore === 'number' && (
                        <>
                          {' '}
                          ·{' '}
                          <span className="text-amber-500 dark:text-amber-400">
                            ★ {(item.averageScore / 10).toFixed(1)}
                          </span>
                        </>
                      )}
                    </p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Airing Simulcasts Shelf */}
        {airingList.length > 0 && (
          <section aria-labelledby="discover-airing">
            <div className="mb-4 flex items-center justify-between">
              <Link
                to="/schedule"
                className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 hover:text-[#0A84FF] dark:text-white"
              >
                <Radio className="h-6 w-6 text-emerald-500 dark:text-emerald-400" />
                <h2 id="discover-airing">Currently Airing Simulcasts</h2>
                <ChevronRight className="h-5 w-5 text-gray-500 dark:text-gray-400" />
              </Link>
            </div>
            <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-2">
              {airingList.map((item) => (
                <motion.div
                  key={`air-${item.id}`}
                  whileHover={{ scale: 1.03 }}
                  className="w-[160px] shrink-0 sm:w-[190px]"
                >
                  <Link to={`/anime/${item.id}`} state={{ anime: item }}>
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-black/10 bg-[#1C1C1E] shadow-lg dark:border-[#2C2C2E]">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        title={item.posterUrl ? undefined : item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                      />
                    </div>
                    <p className="mt-2.5 truncate text-sm font-bold text-gray-900 dark:text-white">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="truncate text-xs text-gray-600 dark:text-gray-400">
                      {item.nativeTitle || item.genre}
                    </p>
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
