import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, Search as SearchIcon, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText, useAnimeTitleResolver } from '../components/AnimeTitleText';
import {
  BrowseFilterPopover,
  type BrowseEntityType,
} from '../components/BrowseFilterPopover';
import { browseAniListAnime } from '../api/anilist';
import { ALL_ANIME_LIST, type AnimeEntry } from '../types/anime';

function isValidBrowseType(value: string | null): value is BrowseEntityType {
  return (
    value === 'Anime' ||
    value === 'Studios' ||
    value === 'Staff' ||
    value === 'Characters'
  );
}

export function BrowsePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const getAnimeTitle = useAnimeTitleResolver();
  const { trendingAnime, heroAnime, catalogMap, registerEntries } = useAppState();

  const initialType = searchParams.get('type');
  const initialGenre = searchParams.get('genre');

  const [selectedBrowse, setSelectedBrowse] = useState<BrowseEntityType>(
    isValidBrowseType(initialType) ? initialType : 'Anime'
  );
  const [selectedGenre, setSelectedGenre] = useState<string>(
    initialGenre && initialGenre.trim() ? initialGenre : 'All genres'
  );
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [fetchedItems, setFetchedItems] = useState<AnimeEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const normalizedGenre =
    selectedGenre === 'All genres' ? undefined : selectedGenre;

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);

    const timer = window.setTimeout(() => {
      browseAniListAnime(
        {
          genre: normalizedGenre,
          search: query.trim() || undefined,
          sort: 'YEAR',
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
    }, query.trim() ? 220 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedGenre, query, registerEntries]);

  const combinedCatalog = useMemo(() => {
    const pool = [
      ...fetchedItems,
      ...trendingAnime,
      ...heroAnime,
      ...Object.values(catalogMap),
      ...ALL_ANIME_LIST,
    ];
    const seen = new Set<string>();
    const unique: AnimeEntry[] = [];
    for (const item of pool) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      unique.push(item);
    }
    return unique;
  }, [fetchedItems, trendingAnime, heroAnime, catalogMap]);

  const animeItems = useMemo(() => {
    const base = fetchedItems.length > 0 ? fetchedItems : combinedCatalog;
    const g = normalizedGenre?.toLowerCase();
    const q = query.trim().toLowerCase();

    return base.filter((item) => {
      if (g) {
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
  }, [fetchedItems, combinedCatalog, normalizedGenre, query]);

  const studioItems = useMemo(() => {
    const map = new Map<string, { name: string; count: number; sample: AnimeEntry }>();
    const q = query.trim().toLowerCase();
    for (const entry of animeItems) {
      const studioName = entry.studio?.trim();
      if (!studioName || studioName === 'Japanese Animation Studio') continue;
      if (q && !studioName.toLowerCase().includes(q)) continue;
      const existing = map.get(studioName);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(studioName, { name: studioName, count: 1, sample: entry });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [animeItems, query]);

  const staffItems = useMemo(() => {
    const map = new Map<string, { key: string; name: string; role: string; imageUrl?: string; anime: AnimeEntry; staffId?: number }>();
    const q = query.trim().toLowerCase();
    for (const entry of animeItems) {
      const crewList = entry.cast ?? [];
      for (const member of crewList) {
        if (!member?.name) continue;
        if (member.roleType === 'CREW') {
          if (q && !member.name.toLowerCase().includes(q)) continue;
          const key = member.name.toLowerCase();
          if (!map.has(key)) {
            map.set(key, {
              key,
              name: member.name,
              role: member.character || 'Staff',
              imageUrl: member.imageUrl,
              anime: entry,
              staffId: member.staffId,
            });
          }
        }
      }
      if (entry.director && (!q || entry.director.toLowerCase().includes(q))) {
        const key = entry.director.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            key,
            name: entry.director,
            role: 'Director',
            anime: entry,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [animeItems, query]);

  const characterItems = useMemo(() => {
    const list: { key: string; name: string; actor: string; imageUrl?: string; anime: AnimeEntry }[] = [];
    const seen = new Set<string>();
    const q = query.trim().toLowerCase();
    for (const entry of animeItems) {
      for (const member of entry.cast ?? []) {
        if (!member?.character || member.roleType === 'CREW') continue;
        if (
          q &&
          !member.character.toLowerCase().includes(q) &&
          !member.name.toLowerCase().includes(q)
        ) {
          continue;
        }
        const key = `${entry.id}:${member.character.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          key,
          name: member.character,
          actor: member.name,
          imageUrl: member.imageUrl,
          anime: entry,
        });
      }
    }
    return list;
  }, [animeItems, query]);

  const handleSelectBrowse = (next: BrowseEntityType) => {
    setSelectedBrowse(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('type', next);
    setSearchParams(nextParams, { replace: true });
  };

  const handleSelectGenre = (next: string) => {
    setSelectedGenre(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'All genres') nextParams.delete('genre');
    else nextParams.set('genre', next);
    setSearchParams(nextParams, { replace: true });
  };

  const pageTitle =
    selectedBrowse === 'Anime'
      ? normalizedGenre || 'New releases'
      : selectedBrowse;

  const activeCount =
    selectedBrowse === 'Anime'
      ? animeItems.length
      : selectedBrowse === 'Studios'
        ? studioItems.length
        : selectedBrowse === 'Staff'
          ? staffItems.length
          : characterItems.length;

  const handleReturn = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] pb-24 text-white">
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-8 sm:pt-7">
        {/* Header Row: Bold title, < Return pill, Q Discover pill, Filter icon */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h1 className="truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {pageTitle}
            </h1>
            <button
              type="button"
              onClick={handleReturn}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/12 bg-[#111111] px-3 text-xs font-medium text-gray-300 transition-colors hover:border-white/25 hover:text-white active:scale-95 whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              aria-expanded={isSearchOpen}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                isSearchOpen || query
                  ? 'border-white/25 bg-white/15 text-white'
                  : 'border-white/12 bg-[#111111] text-gray-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <SearchIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Discover</span>
            </button>

            <BrowseFilterPopover
              selectedBrowse={selectedBrowse}
              selectedGenre={selectedGenre}
              onSelectBrowse={handleSelectBrowse}
              onSelectGenre={handleSelectGenre}
              showBrowseRow
              triggerLabel="Open browse filters"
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
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${selectedBrowse.toLowerCase()}...`}
                  aria-label={`Search ${selectedBrowse}`}
                  autoFocus
                  className="flex-1 bg-transparent text-sm text-white placeholder-gray-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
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

        {/* Count Label */}
        <p className="mt-4 text-sm text-gray-400 tabular-nums">
          {isLoading && activeCount === 0
            ? 'Loading…'
            : `${activeCount} ${
                selectedBrowse === 'Anime'
                  ? activeCount === 1
                    ? 'title'
                    : 'titles'
                  : selectedBrowse.toLowerCase()
              }`}
        </p>

        {/* 2-Column Content Grids */}
        {selectedBrowse === 'Anime' && (
          isLoading && animeItems.length === 0 ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-[#0A0A0A]" />
                  <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#0A0A0A]" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-[#0A0A0A]" />
                </div>
              ))}
            </div>
          ) : animeItems.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#0A0A0A] px-6 py-14 text-center">
              <p className="text-base font-semibold text-white">No titles found</p>
              <p className="mt-1 text-sm text-gray-400">
                Try another genre or clear your search.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
              {animeItems.map((item) => {
                const titleText = getAnimeTitle(item);
                const subtitleText =
                  (item.romajiTitle && item.romajiTitle !== titleText
                    ? item.romajiTitle
                    : item.nativeTitle && item.nativeTitle !== titleText
                      ? item.nativeTitle
                      : item.genre) || 'Anime';

                return (
                  <motion.div
                    key={`browse-${item.id}`}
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
                        {subtitleText}
                      </p>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )
        )}

        {selectedBrowse === 'Studios' && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
            {studioItems.map((studio) => (
              <Link
                key={studio.name}
                to={`/search?q=${encodeURIComponent(studio.name)}`}
                className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A0A] transition-colors hover:bg-white/[0.06]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#0A0A0A]">
                  <ArtworkDisplay
                    imageUrl={studio.sample.bannerImage || studio.sample.posterUrl}
                    alt={studio.name}
                    anime={studio.sample}
                    artTheme={studio.sample.artTheme}
                    variant="hero"
                    className="h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                </div>
                <div className="p-3">
                  <p className="truncate text-sm font-semibold text-white">
                    {studio.name}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400 tabular-nums">
                    {studio.count} {studio.count === 1 ? 'title' : 'titles'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {selectedBrowse === 'Staff' && (
          staffItems.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#0A0A0A] px-6 py-14 text-center">
              <p className="text-sm text-gray-400">
                Open a series to load full staff and creator credits.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
              {staffItems.map((person) => (
                <Link
                  key={person.key}
                  to={
                    person.staffId
                      ? `/person/${person.staffId}`
                      : `/anime/${person.anime.id}`
                  }
                  state={{ anime: person.anime }}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                    {person.imageUrl ? (
                      <img
                        src={person.imageUrl}
                        alt={person.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <ArtworkDisplay
                        imageUrl={person.anime.posterUrl}
                        alt={person.name}
                        anime={person.anime}
                        artTheme={person.anime.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover opacity-75"
                      />
                    )}
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-semibold text-white">
                    {person.name}
                  </p>
                  <p className="line-clamp-1 text-xs text-gray-400">
                    {person.role}
                  </p>
                </Link>
              ))}
            </div>
          )
        )}

        {selectedBrowse === 'Characters' && (
          characterItems.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#0A0A0A] px-6 py-14 text-center">
              <p className="text-sm text-gray-400">
                Open a series to load full character rosters.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
              {characterItems.map((character) => (
                <Link
                  key={character.key}
                  to={`/anime/${character.anime.id}`}
                  state={{ anime: character.anime }}
                  className="group block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0A]">
                    {character.imageUrl ? (
                      <img
                        src={character.imageUrl}
                        alt={character.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <ArtworkDisplay
                        imageUrl={character.anime.posterUrl}
                        alt={character.name}
                        anime={character.anime}
                        artTheme={character.anime.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover opacity-75"
                      />
                    )}
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-semibold text-white">
                    {character.name}
                  </p>
                  <p className="line-clamp-1 text-xs text-gray-400">
                    {character.actor}
                  </p>
                </Link>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
