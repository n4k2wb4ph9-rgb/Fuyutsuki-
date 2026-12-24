import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search as SearchIcon,
  Mic,
  X,
  MoreHorizontal,
  Delete,
  User,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { fetchAnimePostersByIds } from '../api/anilist';
import {
  mergeAnimeSearchResults,
  searchAnimeEverywhere as searchAnime,
  searchLocalAnime,
} from '../api/searchCatalog';
import type { AnimeEntry } from '../types/anime';
import { groupSequelsForSearch } from '../utils/searchGrouping';
import {
  formatSearchResultMeta,
  readRecentSearches,
  removeRecentSearchById,
  upsertRecentSearch,
  writeRecentSearches,
  type RecentSearchItem,
} from '../utils/searchHistory';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { fetchAnikuraSearch } from '../services/anikuraCatalog';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

export function SearchPage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    trendingAnime,
    catalogMap,
    registerEntries,
    userProfile,
    isAuthenticated,
    setProfileOpen,
    isInLibrary,
    toggleLibrary,
    showToast,
  } = useAppState();

  const [query, setQuery] = useState(() => searchParams.get('q')?.trim() || '');
  const [isFocused, setIsFocused] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(() =>
    isAuthenticated ? readRecentSearches() : []
  );
  const [liveResults, setLiveResults] = useState<{
    query: string;
    entries: AnimeEntry[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const attemptedPosterIdsRef = useRef<Set<string>>(new Set());

  // Clear or hydrate recent searches when authentication changes
  useEffect(() => {
    if (!isAuthenticated) {
      setRecentSearches([]);
      return;
    }
    setRecentSearches(readRecentSearches());
  }, [isAuthenticated]);

  // Sync recent searches to storage only while signed in
  useEffect(() => {
    if (isAuthenticated) {
      writeRecentSearches(recentSearches);
    }
  }, [isAuthenticated, recentSearches]);

  // Hydrate missing posters for stored recent items when signed in
  useEffect(() => {
    if (!isAuthenticated || recentSearches.length === 0) return;
    const missingNumericIds = recentSearches
      .filter(
        (item) =>
          !item.posterUrl &&
          /^\d+$/.test(item.id) &&
          !attemptedPosterIdsRef.current.has(item.id)
      )
      .map((item) => {
        attemptedPosterIdsRef.current.add(item.id);
        return Number(item.id);
      });
    if (missingNumericIds.length === 0) return;

    const controller = new AbortController();
    fetchAnimePostersByIds(missingNumericIds, controller.signal)
      .then((posters) => {
        if (controller.signal.aborted || Object.keys(posters).length === 0) return;
        setRecentSearches((prev) =>
          prev.map((item) =>
            !item.posterUrl && posters[item.id]
              ? { ...item, posterUrl: posters[item.id] }
              : item
          )
        );
      })
      .catch(() => {
        // ArtworkDisplay renders styled fallback if offline
      });

    return () => controller.abort();
  }, [isAuthenticated, recentSearches]);

  // Close row action menus on outside click or Escape; also dismiss search focus on Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-search-row-menu]')) return;
      setOpenMenuKey(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenuKey) {
          setOpenMenuKey(null);
          return;
        }
        setIsFocused(false);
        setShowKeyboard(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuKey]);


  // Keep /search?q= in sync for shareable searches (no searchParams dep → avoids loops)
  useEffect(() => {
    const trimmed = query.trim();
    const current = new URLSearchParams(window.location.search).get('q')?.trim() || '';
    if (trimmed === current) return;
    if (!trimmed) {
      if (current) setSearchParams({}, { replace: true });
      return;
    }
    setSearchParams({ q: trimmed }, { replace: true });
  }, [query, setSearchParams]);

  // Prefer the Anikura search index, retaining the multi-source catalog as fallback.
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveResults(null);
      setIsLoading(false);
      return;
    }

    // Keep local title matches available for short queries; remote search
    // providers need at least two characters to return useful results.
    if (trimmed.length < 2) {
      setLiveResults({ query: trimmed, entries: [] });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        let entries: AnimeEntry[] = [];
        try {
          entries = await fetchAnikuraSearch(trimmed, {
            light: true,
            signal: controller.signal,
          });
        } catch {
          // Anikura is primary; the established search providers remain the fallback.
        }
        if (controller.signal.aborted) return;
        if (entries.length === 0) {
          entries = await searchAnime(trimmed, 50, controller.signal, (primary) => {
            if (controller.signal.aborted) return;
            registerEntries(primary);
            setLiveResults({ query: trimmed, entries: primary });
          });
        }
        if (controller.signal.aborted) return;
        registerEntries(entries);
        setLiveResults({ query: trimmed, entries });
      } catch (err) {
        if (!controller.signal.aborted) {
          // Keep prior results if any; otherwise empty list (not null) so UI shows "No Results".
          setLiveResults((prev) =>
            prev?.query === trimmed ? prev : { query: trimmed, entries: [] }
          );
          console.warn('[search]', err);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, registerEntries]);

  const activeResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const localMatches = mergeAnimeSearchResults(
      searchLocalAnime(Object.values(catalogMap), trimmed),
      searchLocalAnime(trendingAnime, trimmed)
    );
    const results =
      liveResults?.query === trimmed
        ? mergeAnimeSearchResults(liveResults.entries, localMatches)
        : localMatches;
    return groupSequelsForSearch(results).slice(0, 24);
  }, [query, liveResults, trendingAnime, catalogMap]);

  const handleDismissFocus = () => {
    setQuery('');
    setIsFocused(false);
    setShowKeyboard(false);
    inputRef.current?.blur();
  };

  const handleOpenAnime = (entry: {
    id: string;
    title: string;
    mediaFormat?: 'TV' | 'MOVIE';
    rawFormat?: string;
    releaseYear?: string;
    genre?: string;
    posterUrl?: string;
    animeEntry?: AnimeEntry;
  }) => {
    if (isAuthenticated) {
      setRecentSearches((prev) =>
        upsertRecentSearch(prev, {
          id: entry.id,
          title: entry.title,
          mediaFormat:
            entry.mediaFormat ||
            (entry.rawFormat?.toUpperCase() === 'MOVIE' ? 'MOVIE' : 'TV'),
          rawFormat: entry.rawFormat,
          releaseYear: entry.releaseYear || '2025',
          genre: entry.genre || 'Anime',
          posterUrl: entry.posterUrl,
        })
      );
    }
    setShowKeyboard(false);
    setIsFocused(false);
    navigate(`/anime/${entry.id}`, {
      state: entry.animeEntry ? { anime: entry.animeEntry } : undefined,
    });
  };

  const handleMicClick = () => {
    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRec) {
      inputRef.current?.focus();
      setIsFocused(true);
      showToast('Type to search anime titles');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      setIsListeningVoice(true);
      setIsFocused(true);
      recognition.onresult = (e) => {
        const spoken = e.results?.[0]?.[0]?.transcript?.trim();
        if (spoken) setQuery(spoken);
      };
      recognition.onerror = () => setIsListeningVoice(false);
      recognition.onend = () => setIsListeningVoice(false);
      recognition.start();
    } catch {
      setIsListeningVoice(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyPress = (char: string) => {
    setQuery((prev) => prev + char);
  };

  const handleBackspace = () => {
    setQuery((prev) => prev.slice(0, -1));
  };

  const hasQuery = query.trim().length > 0;

  return (
    <div
      className={`min-h-screen bg-black text-white ${
        showKeyboard
          ? 'pb-80 md:pb-[max(env(safe-area-inset-bottom),4rem)]'
          : 'pb-[max(env(safe-area-inset-bottom),5rem)]'
      }`}
    >
      {/* Focus Dimming Overlay: dims background behind search bar & results when keyboard/focus is active */}
      <AnimatePresence>
        {isFocused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            aria-hidden="true"
            onClick={() => {
              setIsFocused(false);
              setShowKeyboard(false);
              inputRef.current?.blur();
            }}
            className="fixed inset-0 z-20 bg-black/80 backdrop-blur-md"
          />
        )}
      </AnimatePresence>

      {/* Top Bar Area with iPhone Safe-Area Insets */}
      <div className="relative z-10 mx-auto max-w-3xl pt-[max(env(safe-area-inset-top),1rem)] pr-[max(env(safe-area-inset-right),1.25rem)] pl-[max(env(safe-area-inset-left),4.5rem)] sm:px-8 sm:pl-20">
        <div
          className={`flex items-center justify-between transition-opacity duration-200 ${
            isFocused ? 'opacity-25' : 'opacity-100'
          }`}
        >
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Search
          </h1>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label={isAuthenticated ? `Open ${userProfile.name} profile` : 'Sign in or open account menu'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-tr from-[#0A84FF] to-[#5E5CE6] text-xs font-bold tracking-wider text-white ring-1 ring-white/20 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            {isAuthenticated ? (
              userProfile.name.slice(0, 2).toUpperCase()
            ) : (
              <User className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Elevated Sticky Pill Search Bar */}
      <header className="sticky top-0 z-30 mx-auto max-w-3xl px-4 pt-3.5 pb-3 sm:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full border px-3.5 backdrop-blur-2xl transition-all duration-200 sm:gap-3 sm:px-4 ${
              isFocused
                ? 'border-white/20 bg-white/14 shadow-[0_8px_32px_rgba(0,0,0,0.85)]'
                : 'border-white/10 bg-white/10'
            }`}
          >
            <SearchIcon
              className="h-5 w-5 shrink-0 text-white/75"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              size={1}
              value={query}
              onFocus={() => {
                setIsFocused(true);
              }}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Shows, Movies, and More"
              aria-label="Shows, Movies, and More"
              className="w-full min-w-0 flex-1 text-ellipsis bg-transparent text-[16px] font-normal text-white placeholder-white/45 caret-[#0A84FF] focus:outline-none"
            />

            {hasQuery && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear query"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/20 text-white transition-colors hover:bg-white/30"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={handleMicClick}
              aria-label="Voice search"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                isListeningVoice
                  ? 'bg-[#0A84FF]/25 text-[#0A84FF]'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <AnimatePresence>
            {(isFocused || hasQuery) && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                onClick={handleDismissFocus}
                aria-label="Dismiss search"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/12 text-white backdrop-blur-xl transition-colors hover:bg-white/22 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <X className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Main Content: Seamless Horizontal Row List (Empty 'Recently Searched' & Active Search Results) */}
      <main className="relative z-30 mx-auto max-w-3xl px-5 pt-2 sm:px-8">
        <AnimatePresence mode="wait">
          {!hasQuery ? (
            !isAuthenticated ? (
              <motion.section
                key="guest-search-empty"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                aria-label="Search Anime"
              >
                <div className="border-t border-white/10 py-14 text-center">
                  <p className="text-base font-semibold text-white/80">
                    Search anime series or movies
                  </p>
                  <p className="mt-1 text-sm text-[#8E8E93]">
                    Log in to save your recent searches across sessions.
                  </p>
                </div>
              </motion.section>
            ) : (
            <motion.section
              key="recent-searched-list"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Recently Searched"
            >
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[20px] font-bold tracking-tight text-white sm:text-2xl">
                  Recently Searched
                </h2>
                {recentSearches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecentSearches([])}
                    className="min-h-[44px] px-2 text-[15px] font-semibold text-[#0A84FF] transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    Clear
                  </button>
                )}
              </div>

              {recentSearches.length === 0 ? (
                <div className="border-t border-white/10 py-14 text-center">
                  <p className="text-base font-semibold text-white/80">
                    No Recent Searches
                  </p>
                  <p className="mt-1 text-sm text-[#8E8E93]">
                    Search anime series or movies above to view matches here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {recentSearches.map((item) => {
                    const catalogMatch =
                      catalogMap[item.id] ||
                      trendingAnime.find(
                        (a) =>
                          a.id === item.id ||
                          a.title.toLowerCase() === item.title.toLowerCase()
                      );
                    const posterUrl = item.posterUrl || catalogMatch?.posterUrl;
                    const menuKey = `recent-${item.id}`;
                    const menuOpen = openMenuKey === menuKey;
                    const inLib = isInLibrary(item.id);
                    const metaLine = formatSearchResultMeta(item);

                    return (
                      <li key={menuKey} className="relative">
                        <div className="flex items-center gap-4 py-3 sm:py-3.5">
                          <Link
                            to={`/anime/${item.id}`}
                            state={catalogMatch ? { anime: catalogMatch } : undefined}
                            onClick={(e) => {
                              e.preventDefault();
                              handleOpenAnime({
                                ...item,
                                posterUrl,
                                animeEntry: catalogMatch,
                              });
                            }}
                            className="group flex min-w-0 flex-1 items-center gap-4 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                          >
                            <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-[10px] bg-[#1C1C1E] ring-1 ring-white/10 sm:w-16">
                              <ArtworkDisplay
                                imageUrl={posterUrl}
                                alt={getAnimeTitle(catalogMatch || item)}
                                title={posterUrl ? undefined : item.title}
                                anime={catalogMatch || item}
                                artTheme={catalogMatch?.artTheme}
                                variant="poster"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-[16px] font-bold leading-snug tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-[17px]">
                                <AnimeTitleText anime={catalogMatch || item} />
                              </p>
                              <p className="mt-0.5 truncate text-[13px] font-medium text-[#8E8E93] sm:text-sm">
                                {metaLine}
                              </p>
                            </div>
                          </Link>

                          <div data-search-row-menu className="relative shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenMenuKey(menuOpen ? null : menuKey);
                              }}
                              aria-label={`${getAnimeTitle(catalogMatch || item)} options`}
                              aria-expanded={menuOpen}
                              className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                            >
                              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                            </button>

                            {menuOpen && (
                              <div className="liquid-glass-surface absolute right-0 top-11 z-40 w-52 overflow-hidden rounded-xl py-1 shadow-2xl">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    handleOpenAnime({
                                      ...item,
                                      posterUrl,
                                      animeEntry: catalogMatch,
                                    });
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                                >
                                  Go to Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleLibrary(item.id, getAnimeTitle(catalogMatch || item));
                                    setOpenMenuKey(null);
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                                >
                                  {inLib ? 'Remove from Library' : 'Add to Library'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRecentSearches((prev) =>
                                      removeRecentSearchById(prev, item.id)
                                    );
                                    setOpenMenuKey(null);
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-red-400 hover:bg-white/10"
                                >
                                  Remove from Recent
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.section>
            )
          ) : (
            <motion.section
              key="active-search-results"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Search Results"
            >
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[20px] font-bold tracking-tight text-white sm:text-2xl">
                  {isLoading && activeResults.length === 0
                    ? 'Searching…'
                    : 'Top Results'}
                </h2>
              </div>

              {isLoading && activeResults.length === 0 ? (
                <div className="divide-y divide-white/10" aria-label="Loading search results">
                  {Array.from({ length: 5 }, (_, idx) => (
                    <div key={idx} className="flex items-center gap-4 py-3.5">
                      <div className="aspect-[2/3] w-14 shrink-0 animate-pulse rounded-[10px] bg-[#1C1C1E] sm:w-16" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-52 animate-pulse rounded bg-white/15" />
                        <div className="h-3.5 w-32 animate-pulse rounded bg-white/10" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activeResults.length === 0 ? (
                <div className="border-t border-white/10 py-14 text-center">
                  <p className="text-base font-semibold text-white/80">
                    No Results Found
                  </p>
                  <p className="mt-1 text-sm text-[#8E8E93]">
                    Try a different anime title, studio, or genre.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {activeResults.map((item) => {
                    const menuKey = `result-${item.id}`;
                    const menuOpen = openMenuKey === menuKey;
                    const inLib = isInLibrary(item.id);
                    const metaLine = formatSearchResultMeta(item);

                    return (
                      <li key={menuKey} className="relative">
                        <div className="flex items-center gap-4 py-3 sm:py-3.5">
                          <Link
                            to={`/anime/${item.id}`}
                            state={{ anime: item }}
                            onClick={(e) => {
                              e.preventDefault();
                              handleOpenAnime({
                                id: item.id,
                                title: item.title,
                                mediaFormat: item.mediaFormat,
                                rawFormat: item.rawFormat,
                                releaseYear: item.releaseYear,
                                genre: item.genre,
                                posterUrl: item.posterUrl,
                                animeEntry: item,
                              });
                            }}
                            className="group flex min-w-0 flex-1 items-center gap-4 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                          >
                            <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-[10px] bg-[#1C1C1E] ring-1 ring-white/10 sm:w-16">
                              <ArtworkDisplay
                                imageUrl={item.posterUrl}
                                alt={getAnimeTitle(item)}
                                title={item.posterUrl ? undefined : item.title}
                                anime={item}
                                artTheme={item.artTheme}
                                variant="poster"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-[16px] font-bold leading-snug tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-[17px]">
                                <AnimeTitleText anime={item} />
                              </p>
                              {item.isUpcoming && (
                                <span className="mt-1 inline-flex rounded-full bg-[#0A84FF]/15 px-2 py-0.5 text-[10px] font-bold text-[#72b7ff]">
                                  Coming soon
                                </span>
                              )}
                              <p className="mt-0.5 truncate text-[13px] font-medium text-[#8E8E93] sm:text-sm">
                                {metaLine}
                              </p>
                            </div>
                          </Link>

                          <div data-search-row-menu className="relative shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenMenuKey(menuOpen ? null : menuKey);
                              }}
                              aria-label={`${getAnimeTitle(item)} options`}
                              aria-expanded={menuOpen}
                              className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                            >
                              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                            </button>

                            {menuOpen && (
                              <div className="liquid-glass-surface absolute right-0 top-11 z-40 w-52 overflow-hidden rounded-xl py-1 shadow-2xl">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    handleOpenAnime({
                                      id: item.id,
                                      title: item.title,
                                      mediaFormat: item.mediaFormat,
                                      rawFormat: item.rawFormat,
                                      releaseYear: item.releaseYear,
                                      genre: item.genre,
                                      posterUrl: item.posterUrl,
                                      animeEntry: item,
                                    });
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                                >
                                  Go to Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleLibrary(item.id, getAnimeTitle(item));
                                    setOpenMenuKey(null);
                                  }}
                                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
                                >
                                  {inLib ? 'Remove from Library' : 'Add to Library'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Touch Keyboard Overlay matching Image 3 (only shown on narrow screens) */}
      <AnimatePresence>
        {showKeyboard && (
          <motion.div
            initial={{ y: 280, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 280, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#1C1C1E]/95 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl backdrop-blur-2xl md:hidden"
          >
            <div className="flex items-center justify-between px-3 pb-2">
              <button
                type="button"
                onClick={() => {
                  setShowKeyboard(false);
                  setIsFocused(false);
                  inputRef.current?.blur();
                }}
                className="min-h-[36px] px-2 text-xs font-semibold text-[#0A84FF] hover:underline"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => setShowKeyboard(false)}
                className="min-h-[36px] px-2 text-xs font-semibold text-white/75 hover:text-white"
              >
                Hide Keyboard
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {KEYBOARD_ROWS.map((row, rIdx) => (
                <div key={`row-${rIdx}`} className="flex justify-center gap-1 px-1">
                  {row.map((char) => (
                    <button
                      key={`key-${char}`}
                      type="button"
                      onClick={() => handleKeyPress(char.toLowerCase())}
                      className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#3A3A3C] text-base font-semibold text-white shadow-sm active:bg-white/30"
                    >
                      {char}
                    </button>
                  ))}
                </div>
              ))}

              <div className="flex justify-center gap-1.5 px-1">
                <button
                  type="button"
                  onClick={() => handleKeyPress(' ')}
                  className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#3A3A3C] text-xs font-medium text-white/80 shadow-sm active:bg-white/30"
                >
                  space
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  aria-label="Backspace"
                  className="flex h-11 w-14 items-center justify-center rounded-lg bg-[#2C2C2E] text-white shadow-sm active:bg-white/25"
                >
                  <Delete className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowKeyboard(false)}
                  className="flex h-11 w-20 items-center justify-center rounded-lg bg-[#0A84FF] text-sm font-semibold text-white shadow-sm"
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
