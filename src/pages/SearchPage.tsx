import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, Mic, X, MoreHorizontal, Globe, Smile, Delete } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { searchAnime } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';
import { ArtworkDisplay } from '../components/ArtworkDisplay';

const BROWSE_CATEGORIES = [
  { id: 'appletv', title: 'Apple TV+', genre: 'All', query: 'apple', badge: 'tv+' },
  { id: 'f1', title: 'Racing & F1', genre: 'Action', query: 'racing' },
  { id: 'mls', title: 'Sports & MLS', genre: 'Sports', query: 'sports' },
  { id: 'free', title: 'Free for Every- one', genre: 'All', query: 'popular' },
  { id: 'kids', title: 'Kids & Family', genre: 'Fantasy', query: 'family' },
  { id: 'drama', title: 'Drama', genre: 'Drama', query: 'drama' },
  { id: 'comedy', title: 'Comedy', genre: 'Comedy', query: 'comedy' },
  { id: 'horror', title: 'Horror', genre: 'Horror', query: 'horror' },
  { id: 'scifi', title: 'Sci-Fi', genre: 'Sci-Fi', query: 'sci-fi' },
  { id: 'action', title: 'Action', genre: 'Action', query: 'action' },
  { id: 'romance', title: 'Romance', genre: 'Romance', query: 'romance' },
  { id: 'reality', title: 'Reality', genre: 'Slice of Life', query: 'slice' },
];

const DEFAULT_RECENT = [
  { id: 1, title: 'Chainsaw Man - The Movie: Reze Arc', type: 'Movie', year: '2025', genre: 'Action' },
  { id: 2, title: 'A Silent Voice: The Movie', type: 'Movie', year: '2017', genre: 'Drama' },
  { id: 3, title: '5 Centimeters Per Second', type: 'Movie', year: '2007', genre: 'Romance' },
  { id: 4, title: 'Suzume', type: 'Movie', year: '2022', genre: 'Fantasy' },
];

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

export function SearchPage() {
  const navigate = useNavigate();
  const { trendingAnime, registerEntries, userProfile, setProfileOpen } = useAppState();
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [recentSearches, setRecentSearches] = useState(DEFAULT_RECENT);
  const [liveResults, setLiveResults] = useState<AnimeEntry[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveResults(null);
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    setIsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAnime(trimmed, 16, controller.signal);
        if (!controller.signal.aborted) {
          registerEntries(res);
          setLiveResults(res);
        }
      } catch {
        if (!controller.signal.aborted) setLiveResults(null);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, registerEntries]);

  const displayedAnime = useMemoList(query, liveResults, trendingAnime);

  const handleKeyPress = (char: string) => {
    setQuery((prev) => prev + char);
  };

  const handleBackspace = () => {
    setQuery((prev) => prev.slice(0, -1));
  };

  const clearRecent = () => {
    setRecentSearches([]);
  };

  return (
    <div className="min-h-screen bg-black pb-44 text-white">
      {/* Top Header matching Apple TV Screenshot */}
      <header className="sticky top-0 z-30 flex flex-col gap-4 bg-black/90 px-5 pt-5 pb-4 backdrop-blur-2xl sm:px-8 sm:pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Search
          </h1>
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setProfileOpen(true)}
            aria-label={`Open ${userProfile.name} profile`}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-sm font-black tracking-wider text-white shadow-md ring-2 ring-white/20"
          >
            {userProfile.name.slice(0, 2).toUpperCase()}
          </motion.button>
        </div>

        {/* Pill Search Input Bar */}
        <div className="relative w-full">
          <div className="flex h-13 w-full items-center gap-3 rounded-full bg-[#1C1C1E] px-4 text-white shadow-xl ring-1 ring-white/15 transition-all focus-within:ring-2 focus-within:ring-[#0A84FF]">
            <SearchIcon className="h-5 w-5 shrink-0 text-white/60" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => {
                setIsFocused(true);
                setShowKeyboard(true);
              }}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Shows, Movies, and More"
              aria-label="Shows, Movies, and More"
              className="flex-1 bg-transparent text-base font-medium text-white placeholder-white/40 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white transition-colors hover:bg-white/30"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <Mic className="h-5 w-5 shrink-0 text-white/60" aria-hidden="true" />
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-5 pt-4 sm:px-8">
        {query.trim().length > 0 || isFocused ? (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {query.trim().length > 0 ? (isLoading ? 'Searching…' : 'Top Results') : 'Recently Searched'}
              </h2>
              {query.trim().length === 0 && recentSearches.length > 0 && (
                <button
                  type="button"
                  onClick={clearRecent}
                  className="text-sm font-semibold text-[#0A84FF] transition-colors hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {query.trim().length === 0 ? (
              <div className="divide-y divide-white/10">
                {recentSearches.map((item) => {
                  const animeMatch = trendingAnime.find((a) => a.title.toLowerCase().includes(item.title.toLowerCase().slice(0, 8))) || trendingAnime[item.id % trendingAnime.length];
                  return (
                    <motion.div
                      key={`recent-${item.id}`}
                      whileHover={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}
                      className="group py-3.5 sm:py-4"
                    >
                      <div className="flex items-center gap-4">
                        <Link
                          to={`/anime/${animeMatch?.id || 1}`}
                          state={{ anime: animeMatch }}
                          className="flex min-w-0 flex-1 items-center gap-4"
                        >
                          <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#1C1C1E] sm:w-16">
                            <ArtworkDisplay
                              imageUrl={animeMatch?.posterUrl}
                              alt={item.title}
                              artTheme={animeMatch?.artTheme}
                              variant="poster"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-base font-bold tracking-tight text-white group-hover:text-[#0A84FF] sm:text-lg">
                              {item.title}
                            </p>
                            <p className="mt-0.5 truncate text-xs font-semibold text-white/50 sm:text-sm">
                              {item.type} · Anime · {item.year}
                            </p>
                          </div>
                        </Link>
                        <button
                          type="button"
                          onClick={() => navigate(`/anime/${animeMatch?.id || 1}`, { state: { anime: animeMatch } })}
                          aria-label={`Options for ${item.title}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/15 hover:text-white"
                        >
                          <MoreHorizontal className="h-5 w-5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {displayedAnime.map((item) => {
                  const isMovie = item.mediaFormat === 'MOVIE';
                  const kind = isMovie ? 'Movie' : 'Series';
                  const metaLine = `${kind} · Anime · ${item.releaseYear || '2025'}`;

                  return (
                    <motion.div
                      key={`search-res-${item.id}`}
                      whileHover={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}
                      className="group py-3.5 sm:py-4"
                    >
                      <div className="flex items-center gap-4">
                        <Link
                          to={`/anime/${item.id}`}
                          state={{ anime: item }}
                          className="flex min-w-0 flex-1 items-center gap-4"
                        >
                          <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#1C1C1E] sm:w-16">
                            <ArtworkDisplay
                              imageUrl={item.posterUrl}
                              alt={item.title}
                              artTheme={item.artTheme}
                              variant="poster"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-base font-bold tracking-tight text-white group-hover:text-[#0A84FF] sm:text-lg">
                              {item.title}
                            </p>
                            <p className="mt-0.5 truncate text-xs font-semibold text-white/50 sm:text-sm">
                              {metaLine}
                            </p>
                          </div>
                        </Link>

                        <button
                          type="button"
                          onClick={() => navigate(`/anime/${item.id}`, { state: { anime: item } })}
                          aria-label={`Options for ${item.title}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/15 hover:text-white"
                        >
                          <MoreHorizontal className="h-5 w-5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
              {BROWSE_CATEGORIES.map((cat, idx) => {
                const sampleAnime = trendingAnime[idx % trendingAnime.length];
                const art = sampleAnime?.posterUrl || sampleAnime?.heroUrl;
                const artTheme = sampleAnime?.artTheme || {
                  from: '#1e1b4b',
                  via: '#312e81',
                  to: '#09090b',
                  accent: '#0A84FF',
                  motif: 'aurora',
                };

                return (
                  <motion.div
                    key={cat.id}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <Link
                      to={
                        cat.id === 'appletv'
                          ? '/browse'
                          : cat.genre === 'All'
                            ? '/browse'
                            : `/browse?genre=${encodeURIComponent(cat.genre)}`
                      }
                      className="group relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#1C1C1E] text-left shadow-lg transition-transform focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:aspect-[16/10]"
                    >
                      <ArtworkDisplay
                        imageUrl={art}
                        alt={cat.title}
                        artTheme={artTheme}
                        variant="landscape"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10"
                      />
                      {cat.badge && (
                        <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 backdrop-blur-md">
                          <span className="text-xs font-black text-white">tv+</span>
                        </div>
                      )}
                      <div className="absolute right-3.5 bottom-3.5 left-3.5 sm:right-4 sm:bottom-4 sm:left-4">
                        <p className="text-base font-black tracking-tight text-white drop-shadow sm:text-lg">
                          {cat.title}
                        </p>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* iOS Virtual Keyboard Overlay matching Screenshot 2 */}
      <AnimatePresence>
        {showKeyboard && (
          <motion.div
            initial={{ y: 300, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 300, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed inset-x-0 bottom-0 z-40 bg-[#1C1C1E]/95 pt-2 pb-6 px-2 backdrop-blur-2xl border-t border-white/10 shadow-2xl sm:max-w-3xl sm:mx-auto sm:rounded-t-3xl"
          >
            {/* Keyboard Top Toolbar */}
            <div className="flex items-center justify-between px-3 pb-2">
              <button
                type="button"
                onClick={() => setShowKeyboard(false)}
                className="text-xs font-medium text-[#0A84FF] hover:underline"
              >
                Done
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowKeyboard(false)}
                  className="text-xs font-semibold text-white/70 hover:text-white"
                >
                  Hide Keyboard
                </button>
              </div>
            </div>

            {/* QWERTY Rows */}
            <div className="flex flex-col gap-2">
              {KEYBOARD_ROWS.map((row, rIdx) => (
                <div key={`row-${rIdx}`} className="flex justify-center gap-1.5 px-1">
                  {row.map((char) => (
                    <motion.button
                      key={`key-${char}`}
                      whileTap={{ scale: 0.9, backgroundColor: 'rgba(255, 255, 255, 0.4)' }}
                      onClick={() => handleKeyPress(char.toLowerCase())}
                      className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#3A3A3C] text-lg font-semibold text-white shadow-sm transition-colors hover:bg-[#48484A]"
                    >
                      {char}
                    </motion.button>
                  ))}
                </div>
              ))}

              {/* Bottom Row */}
              <div className="flex justify-center gap-1.5 px-1">
                <button
                  type="button"
                  onClick={() => handleKeyPress('.')}
                  className="flex h-11 w-12 items-center justify-center rounded-lg bg-[#2C2C2E] text-base font-semibold text-white shadow-sm"
                >
                  123
                </button>
                <button
                  type="button"
                  onClick={() => handleKeyPress(' ')}
                  className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#3A3A3C] text-sm font-medium text-white/70 shadow-sm"
                >
                  space
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="flex h-11 w-14 items-center justify-center rounded-lg bg-[#2C2C2E] text-white shadow-sm"
                >
                  <Delete className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowKeyboard(false);
                  }}
                  className="flex h-11 w-20 items-center justify-center rounded-lg bg-[#0A84FF] text-white shadow-sm font-medium text-sm"
                >
                  Search
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function useMemoList(query: string, liveResults: AnimeEntry[] | null, trendingAnime: AnimeEntry[]) {
  const q = query.trim().toLowerCase();
  if (liveResults && liveResults.length > 0) return liveResults;
  if (!q) return trendingAnime.slice(0, 8);
  return trendingAnime
    .filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q) ||
        item.studio.toLowerCase().includes(q)
    )
    .slice(0, 10);
}
