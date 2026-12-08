import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, SlidersHorizontal, X, Tv } from 'lucide-react';
import { browseAniListAnime } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';
import { useAppState } from '../context/AppStateContext';
import {
  ANIKURA_GENRES,
  filterAndSortBrowseAnime,
  type BrowseSortOption,
} from '../utils/catalog';
import { groupSequelsForSearch } from '../utils/searchGrouping';
import { ArtworkDisplay } from '../components/ArtworkDisplay';

export function BrowsePage() {
  const [searchParams] = useSearchParams();
  const { trendingAnime, registerEntries, settings, setProfileOpen } = useAppState();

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
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(e.target as Node)
      ) {
        setFiltersOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [filtersOpen]);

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
            perPage: 28,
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
    const filteredBase = base.filter((item) =>
      settings.matureFilter ? !item.genres.includes('Ecchi') : true
    );
    const groupedBase = query.trim()
      ? groupSequelsForSearch(filteredBase)
      : filteredBase;
    const mapped = groupedBase.map((entry) => ({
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
    <div className="min-h-screen bg-black pb-28 text-white">
      {/* Top Header matching Screenshot 1-to-1 */}
      <header className="sticky top-0 z-30 bg-black/95 px-5 pt-5 pb-4 backdrop-blur-2xl sm:px-8 sm:pt-6">
        <div className="flex items-center gap-4">
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setProfileOpen(true)}
            aria-label="Open profile or menu"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1C1C1E] text-white ring-1 ring-white/20 shadow-lg"
          >
            <Tv className="h-5 w-5 text-white" />
          </motion.button>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Browse</h1>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div className="relative flex-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-white/40"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles..."
              aria-label="Search anime titles"
              className="h-12 w-full rounded-2xl bg-[#1C1C1E] pr-9 pl-11 text-base font-medium text-white placeholder-white/40 shadow-inner ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-[#0A84FF]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div ref={filterPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              aria-label="Toggle browse filters"
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1C1C1E] transition-colors ring-1 ring-white/10 ${
                filtersOpen || formatFilter !== 'ALL' || statusFilter !== 'ALL'
                  ? 'bg-[#0A84FF] text-white ring-[#0A84FF]'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </button>

            <AnimatePresence>
              {filtersOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  className="absolute top-14 right-0 z-40 w-64 space-y-3 rounded-2xl bg-[#1C1C1E] p-4 shadow-2xl ring-1 ring-white/15"
                >
                  <div>
                    <label
                      htmlFor="browse-format-select"
                      className="block text-[11px] font-bold uppercase tracking-wider text-white/50"
                    >
                      Format
                    </label>
                    <select
                      id="browse-format-select"
                      value={formatFilter}
                      onChange={(e) => setFormatFilter(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl bg-black/60 px-3 text-xs font-semibold text-white ring-1 ring-white/10 focus:outline-none"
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
                      className="block text-[11px] font-bold uppercase tracking-wider text-white/50"
                    >
                      Status
                    </label>
                    <select
                      id="browse-status-select"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl bg-black/60 px-3 text-xs font-semibold text-white ring-1 ring-white/10 focus:outline-none"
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
                      className="block text-[11px] font-bold uppercase tracking-wider text-white/50"
                    >
                      Sort By
                    </label>
                    <select
                      id="browse-sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as BrowseSortOption)}
                      className="mt-1 h-10 w-full rounded-xl bg-black/60 px-3 text-xs font-semibold text-white ring-1 ring-white/10 focus:outline-none"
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

        {/* Horizontal Genre Pills matching Screenshot */}
        <div className="scrollbar-hide mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {availableGenres.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-white text-black font-bold shadow-md'
                    : 'bg-[#1C1C1E] text-white/80 hover:text-white ring-1 ring-white/10'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </header>

      {/* Grid matching Screenshot: 2-column vertical poster grid with titles and subtitles */}
      <main className="mx-auto max-w-7xl px-5 pt-4 sm:px-8">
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
          <div className="mt-6 rounded-3xl bg-[#1C1C1E] p-10 text-center ring-1 ring-white/10">
            <p className="text-base font-bold text-white">No Results Found</p>
            <p className="mt-1 text-sm text-white/50">
              Try clearing a genre or format filter, or search for another title.
            </p>
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {displayedResults.map((item) => (
              <motion.div
                key={item.id}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                <Link
                  to={`/anime/${item.id}`}
                  state={{ anime: item }}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#1C1C1E] shadow-xl">
                    <ArtworkDisplay
                      imageUrl={item.posterUrl}
                      alt={item.title}
                      title={item.posterUrl ? undefined : item.title}
                      artTheme={item.artTheme}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  </div>
                  <p className="mt-2 truncate text-base font-bold tracking-tight text-white group-hover:text-[#0A84FF]">
                    {item.title}
                  </p>
                  <p className="truncate text-xs font-semibold text-white/50">
                    {item.nativeTitle || `${item.genre} · ${item.releaseYear || '2025'}`}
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
