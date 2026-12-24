import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarDays,
  Compass,
  Dices,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { fetchAnimePostersByIds } from '../api/anilist';
import {
  mergeAnimeSearchResults,
  searchAnimeEverywhere as searchAnime,
  searchLocalAnime,
} from '../api/searchCatalog';
import { createFallbackAnimeEntry, type AnimeEntry } from '../types/anime';
import { AnimeCoverTrigger } from '../components/AnimeCoverTrigger';
import type { WatchHistoryRecord } from '../utils/catalog';
import { groupSequelsForSearch } from '../utils/searchGrouping';
import {
  classifySearchMediaKind,
  formatFuyutsukiSearchMeta,
  readRecentSearches,
  removeRecentSearchById,
  upsertRecentSearch,
  writeRecentSearches,
  type RecentSearchItem,
  type SearchMediaKind,
} from '../utils/searchHistory';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { fetchAnikuraSearch } from '../services/anikuraCatalog';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';

type SearchTab = 'All' | 'Shows' | 'Movies' | 'Extras' | 'People';

const SEARCH_TABS: readonly SearchTab[] = [
  'All',
  'Shows',
  'Movies',
  'Extras',
  'People',
] as const;

interface PersonResult {
  key: string;
  name: string;
  subtitle: string;
  imageUrl?: string;
  targetPath?: string;
  animeState?: AnimeEntry;
}

interface AniListPeopleResponse {
  data?: {
    staff?: {
      staff?: Array<{
        id: number;
        name?: { full?: string; native?: string };
        primaryOccupations?: string[];
        image?: { large?: string; medium?: string };
      }>;
    };
    characters?: {
      characters?: Array<{
        id: number;
        name?: { full?: string; native?: string };
        image?: { large?: string; medium?: string };
        media?: {
          nodes?: Array<{
            id?: number;
            title?: { english?: string; romaji?: string };
          }>;
        };
      }>;
    };
  };
}

function getEntryTotalEpisodes(entry?: AnimeEntry): number | undefined {
  if (!entry) return undefined;
  if (
    typeof entry.totalEpisodes === 'number' &&
    Number.isFinite(entry.totalEpisodes) &&
    entry.totalEpisodes > 0
  ) {
    return Math.floor(entry.totalEpisodes);
  }
  const firstSeason = entry.seasons?.[0];
  if (
    firstSeason &&
    typeof firstSeason.episodeCount === 'number' &&
    firstSeason.episodeCount > 0
  ) {
    return Math.floor(firstSeason.episodeCount);
  }
  if (firstSeason && Array.isArray(firstSeason.episodes) && firstSeason.episodes.length > 0) {
    return firstSeason.episodes.length;
  }
  return undefined;
}

function matchesSearchTab(
  tab: SearchTab,
  item: {
    mediaFormat?: 'TV' | 'MOVIE';
    rawFormat?: string;
    isSpecials?: boolean;
  }
): boolean {
  if (tab === 'All') return true;
  if (tab === 'People') return false;
  const kind: SearchMediaKind = classifySearchMediaKind(item);
  if (tab === 'Shows') return kind === 'Show';
  if (tab === 'Movies') return kind === 'Movie';
  if (tab === 'Extras') return kind === 'Extra';
  return true;
}

function searchLocalPeople(entries: AnimeEntry[], query: string): PersonResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: PersonResult[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    if (entry.director && entry.director.toLowerCase().includes(q)) {
      const key = `dir-${entry.director.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          key,
          name: entry.director,
          subtitle: `Director · ${entry.title}`,
          targetPath: `/anime/${entry.id}`,
          animeState: entry,
        });
      }
    }
    if (Array.isArray(entry.cast)) {
      for (const member of entry.cast) {
        const nameMatch = member.name?.toLowerCase().includes(q);
        const charMatch = member.character?.toLowerCase().includes(q);
        if (!nameMatch && !charMatch) continue;
        const idPart = member.staffId ? `staff-${member.staffId}` : `cast-${member.name.toLowerCase()}`;
        if (seen.has(idPart)) continue;
        seen.add(idPart);
        results.push({
          key: idPart,
          name: member.name,
          subtitle: member.character
            ? `${member.character} · ${entry.title}`
            : member.roleType === 'CREW'
              ? `Staff · ${entry.title}`
              : `Voice Actor · ${entry.title}`,
          imageUrl: member.imageUrl,
          targetPath: member.staffId ? `/person/${member.staffId}` : `/anime/${entry.id}`,
          animeState: member.staffId ? undefined : entry,
        });
        if (results.length >= 16) return results;
      }
    }
  }
  return results;
}

const PEOPLE_GRAPHQL_QUERY = `
query SearchPeople($search: String!) {
  staff: Page(perPage: 10) {
    staff(search: $search, sort: [SEARCH_MATCH]) {
      id
      name { full native }
      primaryOccupations
      image { large medium }
    }
  }
  characters: Page(perPage: 8) {
    characters(search: $search, sort: [SEARCH_MATCH]) {
      id
      name { full native }
      image { large medium }
      media(perPage: 1) {
        nodes {
          id
          title { english romaji }
        }
      }
    }
  }
}
`;

export function SearchPage() {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    trendingAnime,
    catalogMap,
    watchHistory,
    registerEntries,
    openPlayer,
    openSettings,
  } = useAppState();

  const [query, setQuery] = useState(() => searchParams.get('q')?.trim() || '');
  const [activeTab, setActiveTab] = useState<SearchTab>('All');
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(() =>
    readRecentSearches()
  );
  const [liveResults, setLiveResults] = useState<{
    query: string;
    entries: AnimeEntry[];
  } | null>(null);
  const [peopleResults, setPeopleResults] = useState<{
    query: string;
    items: PersonResult[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPeopleLoading, setIsPeopleLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const attemptedPosterIdsRef = useRef<Set<string>>(new Set());

  // Persist local search history (max 10 items, newest first, deduped)
  useEffect(() => {
    writeRecentSearches(recentSearches);
  }, [recentSearches]);

  // Focus input when entering search on desktop/non-touch screens without jarring scroll
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (window.matchMedia('(pointer: fine)').matches) {
        inputRef.current?.focus();
      }
    }, 60);
    return () => window.clearTimeout(id);
  }, []);

  // Hydrate missing posters for stored recent items
  useEffect(() => {
    if (recentSearches.length === 0) return;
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
  }, [recentSearches]);

  // Keep /search?q= in sync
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

  // Close search on Escape
  const handleCancel = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (query.trim()) {
          setQuery('');
          inputRef.current?.focus();
        } else {
          handleCancel();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Debounced anime search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || activeTab === 'People') {
      if (!trimmed) setLiveResults(null);
      setIsLoading(false);
      return;
    }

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
          // Primary catalog unavailable; fall back to multi-source search
        }
        if (controller.signal.aborted) return;
        const supplemental = await searchAnime(trimmed, 50, controller.signal, (primary) => {
          if (controller.signal.aborted) return;
          registerEntries(primary);
          setLiveResults({ query: trimmed, entries: [...entries, ...primary] });
        });
        if (controller.signal.aborted) return;
        const merged = new Map<string, AnimeEntry>();
        const byMalId = new Map<number, AnimeEntry>();
        for (const item of [...entries, ...supplemental]) {
          const existing = item.malId ? byMalId.get(item.malId) : merged.get(item.id);
          if (existing) {
            if (item.isUpcoming) {
              existing.isUpcoming = true;
              existing.upcoming = item.upcoming;
              existing.status = item.status;
              existing.synopsis = item.synopsis || existing.synopsis;
              existing.releaseYear = item.releaseYear || existing.releaseYear;
              existing.totalEpisodes = item.totalEpisodes;
              existing.malId = existing.malId || item.malId;
            }
            continue;
          }
          merged.set(item.id, item);
          if (item.malId) byMalId.set(item.malId, item);
        }
        entries = Array.from(merged.values());
        registerEntries(entries);
        setLiveResults({ query: trimmed, entries });
      } catch (err) {
        if (!controller.signal.aborted) {
          setLiveResults((prev) =>
            prev?.query === trimmed ? prev : { query: trimmed, entries: [] }
          );
          console.warn('[search]', err);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, activeTab, registerEntries]);

  // Debounced People search via existing AniList proxy with local fallback
  useEffect(() => {
    const trimmed = query.trim();
    if (activeTab !== 'People' || !trimmed) {
      if (!trimmed) setPeopleResults(null);
      setIsPeopleLoading(false);
      return;
    }

    if (trimmed.length < 2) {
      setPeopleResults({ query: trimmed, items: [] });
      setIsPeopleLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsPeopleLoading(true);
    const timer = window.setTimeout(async () => {
      const localPool = [...Object.values(catalogMap), ...trendingAnime];
      const localFallback = searchLocalPeople(localPool, trimmed);
      try {
        const res = await fetch('/api/anilist/graphql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: PEOPLE_GRAPHQL_QUERY,
            variables: { search: trimmed },
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as AniListPeopleResponse;
        if (controller.signal.aborted) return;

        const mapped: PersonResult[] = [];
        const seen = new Set<string>();

        for (const staff of json.data?.staff?.staff ?? []) {
          if (!staff?.id || !staff.name?.full) continue;
          const key = `staff-${staff.id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const occ = staff.primaryOccupations?.filter(Boolean).slice(0, 2).join(', ');
          mapped.push({
            key,
            name: staff.name.full,
            subtitle: occ || 'Staff / Voice Actor',
            imageUrl: staff.image?.large || staff.image?.medium,
            targetPath: `/person/${staff.id}`,
          });
        }

        for (const ch of json.data?.characters?.characters ?? []) {
          if (!ch?.id || !ch.name?.full) continue;
          const key = `char-${ch.id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const firstMedia = ch.media?.nodes?.[0];
          const mediaTitle = firstMedia?.title?.english || firstMedia?.title?.romaji;
          mapped.push({
            key,
            name: ch.name.full,
            subtitle: mediaTitle ? `Character · ${mediaTitle}` : 'Character',
            imageUrl: ch.image?.large || ch.image?.medium,
            targetPath: firstMedia?.id ? `/anime/${firstMedia.id}` : undefined,
          });
        }

        setPeopleResults({
          query: trimmed,
          items: mapped.length > 0 ? mapped : localFallback,
        });
      } catch {
        if (!controller.signal.aborted) {
          setPeopleResults({ query: trimmed, items: localFallback });
        }
      } finally {
        if (!controller.signal.aborted) setIsPeopleLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, activeTab, catalogMap, trendingAnime]);

  // Deduplicated Continue Watching items from watchHistory
  const continueItems = useMemo(() => {
    const seen = new Set<string>();
    const unique: WatchHistoryRecord[] = [];
    for (const rec of [...watchHistory].sort(
      (a, b) => (b.watchedAt || 0) - (a.watchedAt || 0)
    )) {
      if (!rec.animeId || seen.has(rec.animeId)) continue;
      seen.add(rec.animeId);
      unique.push(rec);
      if (unique.length >= 6) break;
    }

    return unique.map((rec) => {
      const entry =
        catalogMap[rec.animeId] ||
        trendingAnime.find((a) => a.id === rec.animeId);
      const epNumber = rec.episodeNumber ?? rec.episode ?? 1;
      return {
        key: `cw-${rec.animeId}-${rec.season}-${epNumber}`,
        animeId: rec.animeId,
        season: rec.season || 1,
        episodeNumber: epNumber,
        resumeTime: rec.currentTime,
        title: entry ? getAnimeTitle(entry) : rec.title || `Anime #${rec.animeId}`,
        posterUrl: entry?.posterUrl || rec.posterUrl,
        entry,
      };
    });
  }, [watchHistory, catalogMap, trendingAnime, getAnimeTitle]);

  const filteredContinueItems = useMemo(() => {
    if (activeTab === 'Movies' || activeTab === 'Extras' || activeTab === 'People') {
      return [];
    }
    return continueItems.filter((item) =>
      item.entry ? matchesSearchTab(activeTab, item.entry) : true
    );
  }, [continueItems, activeTab]);

  const continueIdSet = useMemo(
    () => new Set(filteredContinueItems.map((c) => c.animeId)),
    [filteredContinueItems]
  );

  const filteredHistoryItems = useMemo(() => {
    if (activeTab === 'People') return [];
    return recentSearches.filter((item) => {
      if (continueIdSet.has(item.id)) return false;
      const catalogMatch = catalogMap[item.id];
      return matchesSearchTab(activeTab, {
        mediaFormat: item.mediaFormat,
        rawFormat: item.rawFormat || catalogMatch?.rawFormat,
        isSpecials: catalogMatch?.isSpecials,
      });
    });
  }, [recentSearches, activeTab, continueIdSet, catalogMap]);

  const historyIdSet = useMemo(
    () => new Set(filteredHistoryItems.map((h) => h.id)),
    [filteredHistoryItems]
  );

  const filteredTrendingItems = useMemo(() => {
    if (activeTab === 'People') return [];
    const seen = new Set<string>();
    const list: AnimeEntry[] = [];
    for (const item of trendingAnime) {
      if (!item?.id || seen.has(item.id)) continue;
      if (continueIdSet.has(item.id) || historyIdSet.has(item.id)) continue;
      if (!matchesSearchTab(activeTab, item)) continue;
      seen.add(item.id);
      list.push(item);
      if (list.length >= 16) break;
    }
    return list;
  }, [trendingAnime, activeTab, continueIdSet, historyIdSet]);

  const activeAnimeResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || activeTab === 'People') return [];
    const localMatches = mergeAnimeSearchResults(
      searchLocalAnime(Object.values(catalogMap), trimmed),
      searchLocalAnime(trendingAnime, trimmed)
    );
    const merged =
      liveResults?.query === trimmed
        ? mergeAnimeSearchResults(liveResults.entries, localMatches)
        : localMatches;
    return groupSequelsForSearch(merged)
      .filter((item) => matchesSearchTab(activeTab, item))
      .slice(0, 28);
  }, [query, activeTab, liveResults, trendingAnime, catalogMap]);

  const activePeopleResults = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || activeTab !== 'People') return [];
    if (peopleResults?.query === trimmed) return peopleResults.items;
    return searchLocalPeople([...Object.values(catalogMap), ...trendingAnime], trimmed);
  }, [query, activeTab, peopleResults, catalogMap, trendingAnime]);

  const quickActions = useMemo(
    () => [
      {
        id: 'discover',
        label: 'Discover',
        keywords: ['discover', 'explore', 'browse', 'new'],
        icon: Compass,
        onClick: () => navigate('/discover'),
      },
      {
        id: 'random',
        label: 'Random',
        keywords: ['random', 'surprise', 'shuffle', 'dice'],
        icon: Dices,
        onClick: () => navigate('/random'),
      },
      {
        id: 'appearance',
        label: 'Appearance',
        keywords: ['appearance', 'theme', 'dark', 'light', 'color', 'settings'],
        icon: Sun,
        onClick: () => openSettings('appearance'),
      },
      {
        id: 'schedule',
        label: 'Schedule',
        keywords: ['schedule', 'airing', 'calendar', 'today', 'episode'],
        icon: CalendarDays,
        onClick: () => navigate('/schedule'),
      },
    ],
    [navigate, openSettings]
  );

  const visibleDefaultActions = quickActions.slice(0, 3);
  const matchingQueryActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || activeTab !== 'All') return [];
    return quickActions.filter(
      (action) =>
        action.label.toLowerCase().includes(q) ||
        action.keywords.some((kw) => kw.includes(q) || q.includes(kw))
    );
  }, [query, activeTab, quickActions]);

  const handleOpenAnime = (entry: {
    id: string;
    title: string;
    mediaFormat?: 'TV' | 'MOVIE';
    rawFormat?: string;
    totalEpisodes?: number;
    releaseYear?: string;
    genre?: string;
    posterUrl?: string;
    animeEntry?: AnimeEntry;
  }) => {
    setRecentSearches((prev) =>
      upsertRecentSearch(
        prev,
        {
          id: entry.id,
          title: entry.title,
          mediaFormat:
            entry.mediaFormat ||
            (entry.rawFormat?.toUpperCase() === 'MOVIE' ? 'MOVIE' : 'TV'),
          rawFormat: entry.rawFormat,
          totalEpisodes: entry.totalEpisodes ?? getEntryTotalEpisodes(entry.animeEntry),
          releaseYear: entry.releaseYear || '',
          genre: entry.genre || 'Anime',
          posterUrl: entry.posterUrl,
        },
        10
      )
    );
    navigate(`/anime/${entry.id}`, {
      state: entry.animeEntry ? { anime: entry.animeEntry } : undefined,
    });
  };

  const hasQuery = query.trim().length > 0;

  return (
    <div className="min-h-screen bg-[#111111] text-white">
      {/* Sticky Minimal Header */}
      <div className="sticky top-0 z-30 bg-[#111111]/95 backdrop-blur-xl">
        <header className="mx-auto flex max-w-2xl items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),0.875rem)] pb-2.5">
          <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or type an action"
              aria-label="Search or type an action"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="w-full min-w-0 bg-transparent text-lg font-normal tracking-tight text-white placeholder-gray-400 caret-white focus:outline-none"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-gray-300 transition-colors hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleCancel}
            className="min-h-[44px] shrink-0 px-1.5 text-base font-medium text-white/80 transition-colors hover:text-white active:opacity-70"
          >
            Cancel
          </button>
        </header>

        {/* Category Tabs */}
        <nav
          aria-label="Search categories"
          className="scrollbar-hide mx-auto flex max-w-2xl items-center gap-1.5 overflow-x-auto border-b border-white/10 px-4 pb-2.5"
        >
          {SEARCH_TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative min-h-[36px] shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="search-category-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-white/10"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Content */}
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-[max(env(safe-area-inset-bottom),3rem)]">
        <AnimatePresence mode="wait" initial={false}>
          {!hasQuery ? (
            activeTab === 'People' ? (
              <motion.section
                key="empty-people"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="flex min-h-[45vh] items-center justify-center px-6 text-center"
              >
                <p className="text-sm text-gray-400">
                  Type a name to find people.
                </p>
              </motion.section>
            ) : (
              <motion.section
                key={`empty-${activeTab}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                {/* Quick Actions (All tab only) */}
                {activeTab === 'All' && (
                  <div className="flex flex-wrap gap-2">
                    {visibleDefaultActions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={action.onClick}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition active:scale-95 hover:bg-white/15"
                        >
                          <Icon className="h-4 w-4 text-gray-200" aria-hidden="true" />
                          <span>{action.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Continue watching */}
                {filteredContinueItems.length > 0 && (
                  <div>
                    <h2 className="mb-2 text-sm font-medium text-gray-400">
                      Continue watching
                    </h2>
                    <ul className="space-y-1">
                      {filteredContinueItems.map((item, idx) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            onClick={() =>
                              openPlayer(
                                item.animeId,
                                item.season,
                                item.episodeNumber,
                                item.resumeTime
                              )
                            }
                            className={`flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                              idx === 0
                                ? 'bg-white/[0.07] hover:bg-white/10'
                                : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-[#0A0A0A]">
                              <ArtworkDisplay
                                imageUrl={item.posterUrl}
                                alt={item.title}
                                title={item.posterUrl ? undefined : item.title}
                                anime={item.entry}
                                artTheme={item.entry?.artTheme}
                                variant="poster"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[15px] font-semibold text-white">
                                {item.entry ? (
                                  <AnimeTitleText anime={item.entry} />
                                ) : (
                                  item.title
                                )}
                              </p>
                              <p className="mt-0.5 truncate text-sm text-gray-400">
                                Episode {item.episodeNumber}
                              </p>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Search history */}
                {filteredHistoryItems.length > 0 && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h2 className="text-sm font-medium text-gray-400">
                        Search history
                      </h2>
                      <button
                        type="button"
                        onClick={() => setRecentSearches([])}
                        className="min-h-[32px] px-1 text-xs font-medium text-gray-400 transition-colors hover:text-white"
                      >
                        Clear
                      </button>
                    </div>
                    <ul className="space-y-0.5">
                      {filteredHistoryItems.map((item) => {
                        const catalogMatch =
                          catalogMap[item.id] ||
                          trendingAnime.find(
                            (a) =>
                              a.id === item.id ||
                              a.title.toLowerCase() === item.title.toLowerCase()
                          );
                        const posterUrl = item.posterUrl || catalogMatch?.posterUrl;
                        const metaLine = formatFuyutsukiSearchMeta({
                          mediaFormat: item.mediaFormat,
                          rawFormat: item.rawFormat || catalogMatch?.rawFormat,
                          isSpecials: catalogMatch?.isSpecials,
                          releaseYear: item.releaseYear || catalogMatch?.releaseYear,
                          totalEpisodes:
                            item.totalEpisodes ?? getEntryTotalEpisodes(catalogMatch),
                        });

                        const historyAnime: AnimeEntry = catalogMatch
                          ? { ...catalogMatch, posterUrl: posterUrl || catalogMatch.posterUrl }
                          : {
                              ...createFallbackAnimeEntry(item.id),
                              id: item.id,
                              title: item.title,
                              posterUrl,
                              mediaFormat: item.mediaFormat,
                              rawFormat: item.rawFormat,
                              releaseYear: item.releaseYear,
                              totalEpisodes: item.totalEpisodes,
                            };

                        return (
                          <li key={`hist-${item.id}`} className="flex items-center gap-1">
                            <AnimeCoverTrigger
                              anime={historyAnime}
                              onActivate={() => {
                                handleOpenAnime({
                                  ...item,
                                  posterUrl,
                                  totalEpisodes:
                                    item.totalEpisodes ?? getEntryTotalEpisodes(catalogMatch),
                                  animeEntry: catalogMatch,
                                });
                              }}
                              ariaLabel={getAnimeTitle(catalogMatch || item)}
                              className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.05]"
                            >
                              <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-[#0A0A0A]">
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
                                <p className="truncate text-[15px] font-semibold text-white">
                                  <AnimeTitleText anime={catalogMatch || item} />
                                </p>
                                <p className="mt-0.5 truncate text-sm text-gray-400">
                                  {metaLine}
                                </p>
                              </div>
                            </AnimeCoverTrigger>
                            <button
                              type="button"
                              onClick={() =>
                                setRecentSearches((prev) =>
                                  removeRecentSearchById(prev, item.id)
                                )
                              }
                              aria-label={`Remove ${item.title} from search history`}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-white/10 hover:text-white"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Trending */}
                {filteredTrendingItems.length > 0 && (
                  <div>
                    <h2 className="mb-2 text-sm font-medium text-gray-400">
                      Trending
                    </h2>
                    <ul className="space-y-0.5">
                      {filteredTrendingItems.map((item) => {
                        const metaLine = formatFuyutsukiSearchMeta({
                          mediaFormat: item.mediaFormat,
                          rawFormat: item.rawFormat,
                          isSpecials: item.isSpecials,
                          releaseYear: item.releaseYear,
                          totalEpisodes: getEntryTotalEpisodes(item),
                        });

                        return (
                          <li key={`trend-${item.id}`}>
                            <AnimeCoverTrigger
                              anime={item}
                              onActivate={() => {
                                handleOpenAnime({
                                  id: item.id,
                                  title: item.title,
                                  mediaFormat: item.mediaFormat,
                                  rawFormat: item.rawFormat,
                                  totalEpisodes: getEntryTotalEpisodes(item),
                                  releaseYear: item.releaseYear,
                                  genre: item.genre,
                                  posterUrl: item.posterUrl,
                                  animeEntry: item,
                                });
                              }}
                              ariaLabel={getAnimeTitle(item)}
                              className="flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.05]"
                            >
                              <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-[#0A0A0A]">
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
                                <p className="truncate text-[15px] font-semibold text-white">
                                  <AnimeTitleText anime={item} />
                                </p>
                                <p className="mt-0.5 truncate text-sm text-gray-400">
                                  {metaLine}
                                </p>
                              </div>
                            </AnimeCoverTrigger>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {filteredContinueItems.length === 0 &&
                  filteredHistoryItems.length === 0 &&
                  filteredTrendingItems.length === 0 && (
                    <div className="flex min-h-[38vh] items-center justify-center px-6 text-center">
                      <p className="text-sm text-gray-400">
                        {activeTab === 'Extras'
                          ? 'No extras available yet. Try searching above.'
                          : 'No results yet. Try searching above.'}
                      </p>
                    </div>
                  )}
              </motion.section>
            )
          ) : activeTab === 'People' ? (
            <motion.section
              key={`results-people-${activeTab}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              aria-label="People search results"
            >
              {isPeopleLoading && activePeopleResults.length === 0 ? (
                <div className="space-y-2" aria-label="Loading people results">
                  {Array.from({ length: 5 }, (_, idx) => (
                    <div key={idx} className="flex items-center gap-3.5 px-2 py-2.5">
                      <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-white/10" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-40 animate-pulse rounded bg-white/15" />
                        <div className="h-3 w-28 animate-pulse rounded bg-white/10" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activePeopleResults.length === 0 ? (
                <div className="flex min-h-[40vh] items-center justify-center px-6 text-center">
                  <p className="text-sm text-gray-400">No results found</p>
                </div>
              ) : (
                <ul className="space-y-1">
                  {activePeopleResults.map((person, idx) => {
                    const rowContent = (
                      <>
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0A0A0A]">
                          {person.imageUrl ? (
                            <img
                              src={person.imageUrl}
                              alt={person.name}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <User className="h-5 w-5 text-gray-400" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-white">
                            {person.name}
                          </p>
                          <p className="mt-0.5 truncate text-sm text-gray-400">
                            {person.subtitle}
                          </p>
                        </div>
                      </>
                    );
                    const rowClass = `flex min-h-[64px] w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                      idx === 0
                        ? 'bg-white/10 hover:bg-white/15'
                        : 'hover:bg-white/[0.05]'
                    }`;

                    return (
                      <li key={person.key}>
                        {person.targetPath ? (
                          <Link
                            to={person.targetPath}
                            state={person.animeState ? { anime: person.animeState } : undefined}
                            className={rowClass}
                          >
                            {rowContent}
                          </Link>
                        ) : (
                          <div className={rowClass}>{rowContent}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.section>
          ) : (
            <motion.section
              key={`results-${activeTab}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Search results"
              className="space-y-5"
            >
              {matchingQueryActions.length > 0 && (
                <div>
                  <h2 className="mb-2 text-sm font-medium text-gray-400">
                    Actions
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {matchingQueryActions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={action.onClick}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition active:scale-95 hover:bg-white/15"
                        >
                          <Icon className="h-4 w-4 text-gray-200" aria-hidden="true" />
                          <span>{action.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {isLoading && activeAnimeResults.length === 0 ? (
                <div className="space-y-2" aria-label="Loading search results">
                  {Array.from({ length: 6 }, (_, idx) => (
                    <div key={idx} className="flex items-center gap-3.5 px-2 py-2">
                      <div className="h-16 w-12 shrink-0 animate-pulse rounded-md bg-white/10" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-48 animate-pulse rounded bg-white/15" />
                        <div className="h-3.5 w-32 animate-pulse rounded bg-white/10" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activeAnimeResults.length === 0 ? (
                matchingQueryActions.length === 0 && (
                  <div className="flex min-h-[40vh] items-center justify-center px-6 text-center">
                    <p className="text-sm text-gray-400">No results found</p>
                  </div>
                )
              ) : (
                <ul className="space-y-1">
                  {activeAnimeResults.map((item, idx) => {
                    const metaLine = formatFuyutsukiSearchMeta({
                      mediaFormat: item.mediaFormat,
                      rawFormat: item.rawFormat,
                      isSpecials: item.isSpecials,
                      releaseYear: item.releaseYear,
                      totalEpisodes: getEntryTotalEpisodes(item),
                    });

                    return (
                      <li key={`res-${item.id}`}>
                        <AnimeCoverTrigger
                          anime={item}
                          onActivate={() => {
                            handleOpenAnime({
                              id: item.id,
                              title: item.title,
                              mediaFormat: item.mediaFormat,
                              rawFormat: item.rawFormat,
                              totalEpisodes: getEntryTotalEpisodes(item),
                              releaseYear: item.releaseYear,
                              genre: item.genre,
                              posterUrl: item.posterUrl,
                              animeEntry: item,
                            });
                          }}
                          ariaLabel={getAnimeTitle(item)}
                          className={`flex min-h-[68px] w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors ${
                            idx === 0
                              ? 'bg-white/10 hover:bg-white/15'
                              : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-[#0A0A0A]">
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
                            <p className="truncate text-[15px] font-semibold text-white">
                              <AnimeTitleText anime={item} />
                            </p>
                            <p className="mt-0.5 truncate text-sm text-gray-400">
                              {metaLine}
                            </p>
                          </div>
                        </AnimeCoverTrigger>
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
