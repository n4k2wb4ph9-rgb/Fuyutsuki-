import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, SlidersHorizontal, X } from 'lucide-react';
import { browseAniListAnime } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';
import { useAppState } from '../context/AppStateContext';
import {
  ANIKURA_GENRES,
  filterAndSortBrowseAnime,
  type BrowseSortOption,
} from '../utils/catalog';
import { ArtworkDisplay } from '../components/ArtworkDisplay';

export function BrowsePage() {
  const [searchParams] = useSearchParams();
  const { trendingAnime, registerEntries, settings } = useAppState();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedGenre, setSelectedGenre] = useState(
    searchParams.get('genre') || 'All'
  );
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<BrowseSortOption>('POPULARITY');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [apiResults, setApiResults] = useState<AnimeEntry[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const qParam = searchParams.get('q');
    const gParam = searchParams.get('genre');
    if (qParam !== null) setQuery(qParam);
    if (gParam !== null) setSelectedGenre(gParam);
  }, [searchParams]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      try {
        const list = await browseAniListAnime(
          {
            search: query.trim() || undefined,
            genre: selectedGenre !== 'All' ? selectedGenre : undefined,
            format: formatFilter !== 'ALL' ? formatFilter : undefined,
            status: statusFilter !== 'ALL' ? statusFilter : undefined,
            sort: sortBy,
            perPage: 24,
          },
          controller.signal
        );
        if (list.length > 0) {
          registerEntries(list);
          setApiResults(list);
        } else {
          setApiResults([]);
        }
      } catch {
        setApiResults(null);
      } finally {
        setIsLoading(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, selectedGenre, formatFilter, statusFilter, sortBy, registerEntries]);

  const displayedResults = useMemo(() => {
    const base = apiResults ?? trendingAnime;
    const mapped = base
      .filter((item) =>
        settings.matureFilter ? !item.genres.includes('Ecchi') : true
      )
      .map((entry) => ({
        ...entry,
        castNames: entry.cast.map((c) => c.name),
      }));

    if (apiResults) {
      return mapped;
    }
    return filterAndSortBrowseAnime(mapped, {
      query,
      genre: selectedGenre,
      format: formatFilter,
      status: statusFilter,
      sort: sortBy,
    });
  }, [
    apiResults,
    trendingAnime,
    settings.matureFilter,
    query,
    selectedGenre,
    formatFilter,
    statusFilter,
    sortBy,
  ]);

  const availableGenres = settings.matureFilter
    ? ANIKURA_GENRES.filter((g) => g !== 'Ecchi')
    : ANIKURA_GENRES;

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto max-w-7xl pt-5 pr-5 pb-4 pl-[72px] sm:pt-6 sm:pr-8 min-[1400px]:pl-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Browse</h1>

          <div className="relative flex w-full items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles..."
                aria-label="Search anime titles"
                className="liquid-glass h-10 w-full rounded-xl pr-8 pl-10 text-sm font-medium placeholder-gray-400 focus:border-[#0A84FF] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-white/15"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              aria-label="Toggle browse filters"
              className={`liquid-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                filtersOpen || formatFilter !== 'ALL' || statusFilter !== 'ALL'
                  ? 'border-[#0A84FF] text-[#0A84FF]'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            <AnimatePresence>
              {filtersOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  className="liquid-glass-surface absolute top-12 right-0 z-30 w-64 space-y-3 rounded-2xl p-4 shadow-2xl"
                >
                  <div>
                    <label
                      htmlFor="browse-format-select"
                      className="block text-[11px] font-bold uppercase tracking-wider text-gray-400"
                    >
                      Format
                    </label>
                    <select
                      id="browse-format-select"
                      value={formatFilter}
                      onChange={(e) => setFormatFilter(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-white/10 bg-black/50 px-2.5 text-xs font-semibold text-white"
                    >
                      <option value="ALL">All Formats</option>
                      <option value="TV">TV Series</option>
                      <option value="MOVIE">Movies</option>
                      <option value="OVA">OVA</option>
                      <option value="ONA">ONA</option>
                      <option value="SPECIAL">Special</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="browse-status-select"
                      className="block text-[11px] font-bold uppercase tracking-wider text-gray-400"
                    >
                      Status
                    </label>
                    <select
                      id="browse-status-select"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-white/10 bg-black/50 px-2.5 text-xs font-semibold text-white"
                    >
                      <option value="ALL">Any Status</option>
                      <option value="RELEASING">Airing</option>
                      <option value="FINISHED">Finished</option>
                      <option value="NOT_YET_RELEASED">Upcoming</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="browse-sort-select"
                      className="block text-[11px] font-bold uppercase tracking-wider text-gray-400"
                    >
                      Sort By
                    </label>
                    <select
                      id="browse-sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as BrowseSortOption)}
                      className="mt-1 h-9 w-full rounded-xl border border-white/10 bg-black/50 px-2.5 text-xs font-semibold text-white"
                    >
                      <option value="POPULARITY">Most Popular</option>
                      <option value="SCORE">Highest Rated</option>
                      <option value="YEAR">Newest Release</option>
                      <option value="TITLE">Alphabetical (A–Z)</option>
                    </select>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Horizontal Genre Chips */}
        <div className="scrollbar-hide mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {availableGenres.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-black'
                    : 'liquid-glass text-gray-300 hover:text-white'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {isLoading && !apiResults ? (
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[2/3] animate-pulse rounded-2xl bg-[#1C1C1E]"
              />
            ))}
          </div>
        ) : displayedResults.length === 0 ? (
          <div className="liquid-glass-surface mt-6 rounded-3xl p-10 text-center">
            <p className="text-base font-bold">No Results Found</p>
            <p className="mt-1 text-sm text-gray-400">
              Try clearing a genre or format filter, or search for another title.
            </p>
          </div>
        ) : (
          <div
            className={`mt-2 grid gap-4 ${
              settings.compactCards
                ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7'
                : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'
            }`}
          >
            {displayedResults.map((item) => (
              <motion.div
                key={item.id}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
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
                  <p className="mt-2 truncate text-sm font-bold tracking-tight">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    {item.nativeTitle || `${item.genre} · ${item.releaseYear}`}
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
