import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, ArrowRight } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  mergeAnimeSearchResults,
  searchAnimeEverywhere as searchAnime,
  searchLocalAnime,
} from '../api/searchCatalog';
import type { AnimeEntry } from '../data/mockData';
import { groupSequelsForSearch } from '../utils/searchGrouping';
import { ArtworkDisplay } from './ArtworkDisplay';
import { AnimeTitleText } from './AnimeTitleText';

export function QuickSearchModal() {
  const navigate = useNavigate();
  const {
    isQuickSearchOpen,
    setQuickSearchOpen,
    trendingAnime,
    catalogMap,
    registerEntries,
  } = useAppState();
  const [query, setQuery] = useState('');
  const [liveResults, setLiveResults] = useState<{
    query: string;
    entries: AnimeEntry[];
  } | null>(null);
  const localEntriesRef = useRef({ catalogMap, trendingAnime });
  localEntriesRef.current = { catalogMap, trendingAnime };

  useEffect(() => {
    if (!isQuickSearchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickSearchOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQuickSearchOpen, setQuickSearchOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAnime(trimmed, 50, controller.signal, (primary) => {
          if (controller.signal.aborted) return;
          registerEntries(primary);
          const localEntries = localEntriesRef.current;
          setLiveResults({
            query: trimmed,
            entries: mergeAnimeSearchResults(
              primary,
              searchLocalAnime(Object.values(localEntries.catalogMap), trimmed),
              searchLocalAnime(localEntries.trendingAnime, trimmed)
            ),
          });
        });
        if (controller.signal.aborted) return;
        registerEntries(res);
        const localEntries = localEntriesRef.current;
        setLiveResults({
          query: trimmed,
          entries: mergeAnimeSearchResults(
            res,
            searchLocalAnime(Object.values(localEntries.catalogMap), trimmed),
            searchLocalAnime(localEntries.trendingAnime, trimmed)
          ),
        });
      } catch {
        if (!controller.signal.aborted) {
          const localEntries = localEntriesRef.current;
          setLiveResults({
            query: trimmed,
            entries: mergeAnimeSearchResults(
              searchLocalAnime(Object.values(localEntries.catalogMap), trimmed),
              searchLocalAnime(localEntries.trendingAnime, trimmed)
            ),
          });
        }
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, registerEntries]);

  const animeMatches = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return groupSequelsForSearch(trendingAnime).slice(0, 6);
    const localMatches = mergeAnimeSearchResults(
      searchLocalAnime(Object.values(catalogMap), trimmed),
      searchLocalAnime(trendingAnime, trimmed)
    );
    const results =
      liveResults?.query === trimmed
        ? mergeAnimeSearchResults(liveResults.entries, localMatches)
        : localMatches;
    return groupSequelsForSearch(results).slice(0, 6);
  }, [liveResults, query, trendingAnime, catalogMap]);

  return (
    <AnimatePresence>
      {isQuickSearchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-16 backdrop-blur-md"
          onClick={() => setQuickSearchOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label="Quick Search"
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-surface w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-black/10 px-4 py-3.5 dark:border-white/10">
              <Search className="h-5 w-5 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search anime or studios..."
                aria-label="Quick search input"
                className="flex-1 bg-transparent text-sm font-medium text-gray-900 placeholder-gray-500 focus:outline-none dark:text-white dark:placeholder-gray-400"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                aria-label="Close quick search"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/10 text-gray-600 hover:text-gray-900 dark:bg-white/10 dark:text-gray-300 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3">
              <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                {query.trim() ? 'Anime Results' : 'Trending Now'}
              </p>
              <div className="space-y-1">
                {animeMatches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setQuickSearchOpen(false);
                      navigate(`/anime/${item.id}`, { state: { anime: item } });
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <div className="aspect-[2/3] h-12 shrink-0 overflow-hidden rounded-lg bg-[#1C1C1E]">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        <AnimeTitleText anime={item} />
                      </p>
                      <p className="truncate text-xs text-gray-600 dark:text-gray-400">
                        {item.genre} · {item.releaseYear} · {item.studio}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-gray-500" />
                  </button>
                ))}
              </div>

              {query.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const q = encodeURIComponent(query.trim());
                    setQuickSearchOpen(false);
                    navigate(`/browse?q=${q}`);
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-black/10 py-2.5 text-xs font-semibold hover:bg-black/15 dark:bg-white/10 dark:hover:bg-white/15"
                >
                  <span>View all matches in Browse</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
