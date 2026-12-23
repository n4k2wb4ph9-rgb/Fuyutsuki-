import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText, useAnimeTitleResolver } from '../components/AnimeTitleText';
import {
  BrowseFilterPopover,
  type BrowseEntityType,
} from '../components/BrowseFilterPopover';
import { browseAniListAnime } from '../api/anilist';
import { ALL_ANIME_LIST, type AnimeEntry } from '../types/anime';

const DISCOVER_GENRE_TABS = [
  'All',
  'Action',
  'Fantasy',
  'Adventure',
  'Drama',
  'Comedy',
  'Supernatural',
  'Romance',
  'Mystery',
  'Sci-Fi',
  'Slice of Life',
  'Thriller',
  'Horror',
  'Sports',
  'Mecha',
  'Psychological',
] as const;

export function DiscoverPage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const { trendingAnime, catalogMap, registerEntries } = useAppState();

  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedBrowse, setSelectedBrowse] = useState<BrowseEntityType>('Anime');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [fetchedItems, setFetchedItems] = useState<AnimeEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const normalizedGenre =
    selectedGenre === 'All genres' ? 'All' : selectedGenre;

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);

    const timer = window.setTimeout(() => {
      browseAniListAnime(
        {
          genre: normalizedGenre === 'All' ? undefined : normalizedGenre,
          search: searchQuery.trim() || undefined,
          sort: 'POPULARITY',
          perPage: 30,
        },
        controller.signal
      )
        .then((list) => {
          if (controller.signal.aborted) return;
          setFetchedItems(list);
          if (list.length > 0) registerEntries(list);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFetchedItems([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false);
        });
    }, searchQuery.trim() ? 220 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedGenre, searchQuery, registerEntries]);

  const localFallbackItems = useMemo(() => {
    const combined = [
      ...trendingAnime,
      ...Object.values(catalogMap),
      ...ALL_ANIME_LIST,
    ];
    const seen = new Set<string>();
    const q = searchQuery.trim().toLowerCase();
    const g = normalizedGenre.toLowerCase();

    return combined.filter((item) => {
      if (!item?.id || seen.has(item.id)) return false;
      seen.add(item.id);
      if (g !== 'all') {
        const matchesGenre =
          item.genre?.toLowerCase() === g ||
          item.genres?.some((entry) => entry.toLowerCase() === g);
        if (!matchesGenre) return false;
      }
      if (q) {
        const hay = [
          item.title,
          item.englishTitle,
          item.romajiTitle,
          item.nativeTitle,
          item.studio,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trendingAnime, catalogMap, normalizedGenre, searchQuery]);

  const displayItems = fetchedItems.length > 0 ? fetchedItems : localFallbackItems;

  const handleBrowseSelect = (browse: BrowseEntityType) => {
    setSelectedBrowse(browse);
    if (browse !== 'Anime') {
      navigate(`/browse?type=${encodeURIComponent(browse)}&genre=${encodeURIComponent(normalizedGenre === 'All' ? 'All genres' : normalizedGenre)}`);
    }
  };

  return (
    <div className="min-h-screen bg-black pb-24 text-white">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-8 sm:pt-7">
        {/* Header Row */}
        <header className="flex items-center justify-between gap-2">
          <h1 className="truncate text-3xl font-bold tracking-tight text-white">
            Discover
          </h1>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              aria-expanded={isSearchOpen}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                isSearchOpen || searchQuery
                  ? 'border-white/25 bg-white/15 text-white'
                  : 'border-white/12 bg-[#111111] text-gray-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <SearchIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Discover</span>
            </button>

            <BrowseFilterPopover
              selectedBrowse={selectedBrowse}
              selectedGenre={normalizedGenre === 'All' ? 'All genres' : normalizedGenre}
              onSelectBrowse={handleBrowseSelect}
              onSelectGenre={(genre) =>
                setSelectedGenre(genre === 'All genres' ? 'All' : genre)
              }
              triggerLabel="Filter discover titles"
            />
          </div>
        </header>

        {/* Inline expandable search bar */}
        <AnimatePresence initial={false}>
          {isSearchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-3 flex h-11 items-center gap-2.5 rounded-xl border border-white/12 bg-[#111111] px-4 focus-within:border-white/35">
                <SearchIcon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Discover..."
                  aria-label="Search Discover"
                  autoFocus
                  className="flex-1 bg-transparent text-sm text-white placeholder-gray-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Horizontal Scrollable Genre Pill Tabs */}
        <nav
          aria-label="Filter by genre"
          className="scrollbar-hide mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {DISCOVER_GENRE_TABS.map((genre) => {
            const active = normalizedGenre.toLowerCase() === genre.toLowerCase();
            return (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`relative shrink-0 rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="discover-genre-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-white/10"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{genre}</span>
              </button>
            );
          })}
        </nav>

        {/* Count Label */}
        <p className="mt-4 text-sm text-gray-400 tabular-nums">
          {isLoading && displayItems.length === 0
            ? 'Loading titles…'
            : `${displayItems.length} ${displayItems.length === 1 ? 'title' : 'titles'}`}
        </p>

        {/* 2-Column Mobile Poster Grid */}
        {isLoading && displayItems.length === 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-[#0A0A0A]" />
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#0A0A0A]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#0A0A0A]" />
              </div>
            ))}
          </div>
        ) : displayItems.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-[#0A0A0A] px-6 py-14 text-center">
            <p className="text-base font-semibold text-white">No titles found</p>
            <p className="mt-1 text-sm text-gray-400">
              Try a different genre or clear your search filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedGenre('All');
                setSearchQuery('');
              }}
              className="mt-4 min-h-[40px] rounded-full bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-gray-200"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
            {displayItems.map((item) => {
              const titleText = getAnimeTitle(item);
              const originalSubtitle =
                (item.romajiTitle && item.romajiTitle !== titleText
                  ? item.romajiTitle
                  : item.nativeTitle && item.nativeTitle !== titleText
                    ? item.nativeTitle
                    : item.genre) || 'Anime';

              return (
                <motion.div
                  key={`disc-${item.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    className="group block focus-visible:outline-2 focus-visible:outline-white/70"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={titleText}
                        title={item.posterUrl ? undefined : titleText}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <p className="mt-2 line-clamp-1 text-sm font-semibold tracking-tight text-white">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="line-clamp-1 text-xs text-gray-400">
                      {originalSubtitle}
                    </p>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
