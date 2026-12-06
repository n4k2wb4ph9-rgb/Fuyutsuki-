import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search as SearchIcon, X } from 'lucide-react';
import { type AnimeEntry } from '../data/mockData';
import { searchAnime } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import { filterAnimeCatalog } from '../utils/catalog';
import { ArtworkDisplay } from '../components/ArtworkDisplay';

const GENRE_FILTERS = ['All', 'Action', 'Fantasy', 'Sci-Fi', 'Adventure', 'Supernatural'];

export function SearchPage() {
  const { trendingAnime, registerEntries } = useAppState();
  const [query, setQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [apiResults, setApiResults] = useState<AnimeEntry[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setApiResults(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const fetched = await searchAnime(trimmed, 15, controller.signal);
        registerEntries(fetched);
        setApiResults(fetched);
      } catch {
        // Fall back to local filter on offline / abort
        setApiResults(null);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [query, registerEntries]);

  const displayedResults = useMemo(() => {
    const source = apiResults ?? trendingAnime;
    const searchable = source.map((entry) => ({
      ...entry,
      castNames: entry.cast.map((c) => c.name),
    }));
    // When apiResults came directly from AniList search, only apply genre filter if set
    return filterAnimeCatalog(
      searchable,
      apiResults ? '' : query,
      selectedGenre
    );
  }, [apiResults, trendingAnime, query, selectedGenre]);

  return (
    <div className="min-h-screen bg-black pb-32 text-white">
      <header className="mx-auto max-w-7xl px-5 pt-6 pb-4 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Search
        </h1>

        <div className="relative mt-4">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Shows, Movies, Studios, and Cast"
            aria-label="Search anime, studios, and cast"
            className="liquid-glass h-13 w-full rounded-2xl pr-11 pl-12 text-base font-medium text-white placeholder-gray-400 focus:border-[#0A84FF] focus:outline-none"
          />
          {query && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-3 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" />
            </motion.button>
          )}
        </div>

        <div className="scrollbar-hide mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {GENRE_FILTERS.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <motion.button
                key={genre}
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setSelectedGenre(genre)}
                className={`min-h-[40px] shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0A84FF] text-white'
                    : 'liquid-glass text-gray-300 hover:text-white'
                }`}
              >
                {genre}
              </motion.button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {isSearching ? (
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[2/3] animate-pulse rounded-2xl bg-[#1C1C1E]"
              />
            ))}
          </div>
        ) : displayedResults.length === 0 ? (
          <div className="liquid-glass-surface mt-6 rounded-3xl p-10 text-center">
            <p className="text-base font-bold tracking-tight text-white">No Results Found</p>
            <p className="mt-1 text-sm text-gray-400">
              Try searching for “Frieren”, “Solo Leveling”, “One Piece”, or “Jujutsu”.
            </p>
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {displayedResults.map((item) => (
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
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]">
                    <ArtworkDisplay
                      imageUrl={item.posterUrl}
                      alt={item.title}
                      title={item.posterUrl ? undefined : item.title}
                      artTheme={item.artTheme}
                      variant="poster"
                    />
                  </div>
                  <p className="mt-2 truncate text-sm font-bold tracking-tight text-white">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    {item.genre} · {item.studio}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
