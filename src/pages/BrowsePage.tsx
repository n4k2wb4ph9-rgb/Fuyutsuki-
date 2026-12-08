import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, Mic, X, ChevronRight, Play, MoreHorizontal } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { searchAnime } from '../api/anilist';
import type { AnimeEntry } from '../data/mockData';
import { groupSequelsForSearch } from '../utils/searchGrouping';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { HeroTitle } from '../components/HeroTitle';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';

export const BROWSE_GENRE_CARDS = [
  { id: 'action', title: 'Action', query: 'Action', colorFrom: 'from-orange-900', colorVia: 'via-red-950', colorTo: 'to-black' },
  { id: 'romance', title: 'Romance', query: 'Romance', colorFrom: 'from-pink-900', colorVia: 'via-purple-950', colorTo: 'to-black' },
  { id: 'isekai', title: 'Isekai', query: 'Fantasy', colorFrom: 'from-blue-900', colorVia: 'via-indigo-950', colorTo: 'to-black' },
  { id: 'shonen', title: 'Shonen', query: 'Action', colorFrom: 'from-amber-900', colorVia: 'via-orange-950', colorTo: 'to-black' },
  { id: 'fantasy', title: 'Fantasy', query: 'Fantasy', colorFrom: 'from-emerald-900', colorVia: 'via-teal-950', colorTo: 'to-black' },
  { id: 'slice', title: 'Slice of Life', query: 'Slice of Life', colorFrom: 'from-violet-900', colorVia: 'via-purple-950', colorTo: 'to-black' },
  { id: 'scifi', title: 'Sci-Fi', query: 'Sci-Fi', colorFrom: 'from-cyan-900', colorVia: 'via-blue-950', colorTo: 'to-black' },
  { id: 'drama', title: 'Drama', query: 'Drama', colorFrom: 'from-rose-900', colorVia: 'via-red-950', colorTo: 'to-black' },
  { id: 'comedy', title: 'Comedy', query: 'Comedy', colorFrom: 'from-yellow-900', colorVia: 'via-amber-950', colorTo: 'to-black' },
] as const;

export function BrowsePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { trendingAnime, registerEntries, setProfileOpen } = useAppState();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [isFocused, setIsFocused] = useState(false);
  const [liveResults, setLiveResults] = useState<AnimeEntry[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);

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
        const res = await searchAnime(trimmed, 24, controller.signal);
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

  const displayedAnime = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (liveResults && liveResults.length > 0) {
      return groupSequelsForSearch(liveResults);
    }
    if (!q) return [];
    const localMatches = trendingAnime.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q) ||
        item.studio.toLowerCase().includes(q)
    );
    return groupSequelsForSearch(localMatches).slice(0, 12);
  }, [query, liveResults, trendingAnime]);

  return (
    <div className="min-h-screen bg-black pb-28 text-white">
      {/* Top Header matching Apple TV search UI */}
      <header className="sticky top-0 z-30 flex flex-col gap-4 bg-black/90 px-5 pt-5 pb-4 backdrop-blur-2xl sm:px-8 sm:pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Browse
          </h1>
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setProfileOpen(true)}
            aria-label="Open profile"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-sm font-black text-white shadow-md ring-2 ring-white/20"
          >
            PR
          </motion.button>
        </div>

        {/* Pill Search Bar */}
        <div className="relative w-full">
          <div className="flex h-13 w-full items-center gap-3 rounded-full bg-[#1C1C1E] px-4 text-white shadow-xl ring-1 ring-white/15 transition-all focus-within:ring-2 focus-within:ring-[#0A84FF]">
            <SearchIcon className="h-5 w-5 shrink-0 text-white/60" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onFocus={() => setIsFocused(true)}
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
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <Mic className="h-5 w-5 shrink-0 text-white/60" aria-hidden="true" />
            )}
          </div>
        </div>
      </header>

      {/* Main Browse Content */}
      <main className="mx-auto max-w-7xl px-5 pt-6 sm:px-8">
        {query.trim().length > 0 ? (
          <div>
            <h2 className="mb-4 text-xl font-bold tracking-tight text-white sm:text-2xl">
              {isLoading ? 'Searching…' : 'Search Results'}
            </h2>
            <div className="divide-y divide-white/10">
              {displayedAnime.map((item) => (
                <div key={`browse-search-${item.id}`} className="py-3.5 sm:py-4">
                  <Link
                    to={`/anime/${item.id}`}
                    state={{ anime: item }}
                    className="flex items-center gap-4 group"
                  >
                    <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-xl bg-[#1C1C1E] sm:w-16">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-bold text-white group-hover:text-[#0A84FF] sm:text-lg">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-white/50">
                        {item.mediaFormat === 'MOVIE' ? 'Movie' : 'Series'} · {item.genre} · {item.releaseYear || '2025'}
                      </p>
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <h2 className="mb-4 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Explore Genres
            </h2>
            {/* 3-Column Grid of Large Genre Cards (Image 2 1-to-1) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {BROWSE_GENRE_CARDS.map((card, idx) => {
                const sample = trendingAnime[idx % trendingAnime.length];
                const art = sample?.bannerImage || sample?.heroUrl || sample?.posterUrl;

                return (
                  <motion.div
                    key={card.id}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Link
                      to={`/browse/genre/${encodeURIComponent(card.title)}`}
                      className={`group relative block aspect-[16/10] w-full overflow-hidden rounded-3xl bg-gradient-to-br ${card.colorFrom} ${card.colorVia} ${card.colorTo} shadow-2xl ring-1 ring-white/15 focus-visible:outline-2 focus-visible:outline-[#0A84FF]`}
                    >
                      {art && (
                        <ArtworkDisplay
                          imageUrl={art}
                          alt={card.title}
                          artTheme={sample?.artTheme}
                          variant="landscape"
                          className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-700 group-hover:scale-105"
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent"
                      />
                      <div className="absolute right-5 bottom-5 left-5 flex items-end justify-between">
                        <span className="text-2xl font-extrabold tracking-tight text-white drop-shadow-lg sm:text-3xl">
                          {card.title}
                        </span>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export function GenreDetailPage() {
  const navigate = useNavigate();
  const { genre } = useParams<{ genre: string }>();
  const decodedGenre = decodeURIComponent(genre || 'Action');

  const { trendingAnime, openPlayer } = useAppState();
  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);
  const [aioResolved, setAioResolved] = useState(false);
  const [aioLogoFailed, setAioLogoFailed] = useState(false);

  const genreItems = useMemo(() => {
    const target = decodedGenre.toLowerCase();
    const matches = trendingAnime.filter(
      (item) =>
        item.genre.toLowerCase() === target ||
        item.genres?.some((g) => g.toLowerCase() === target)
    );
    return matches.length > 0 ? matches : trendingAnime;
  }, [trendingAnime, decodedGenre]);

  const featured = genreItems[0] || trendingAnime[0];

  useEffect(() => {
    if (!featured?.id) {
      setAioMeta(null);
      setAioResolved(true);
      return;
    }
    const controller = new AbortController();
    setAioMeta(null);
    setAioResolved(false);
    setAioLogoFailed(false);

    fetchAioMeta(featured.id, {
      title: featured.title,
      type: featured.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioMeta(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioMeta(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAioResolved(true);
      });

    return () => controller.abort();
  }, [featured?.id, featured?.title, featured?.mediaFormat]);

  const logoUrl =
    !aioLogoFailed && aioMeta?.logo && aioMeta.logo.trim() ? aioMeta.logo.trim() : '';
  const heroBackdrop =
    aioMeta?.background ||
    featured?.bannerImage ||
    featured?.heroUrl ||
    featured?.posterUrl;

  const popularItems = genreItems.slice(0, 10);
  const topRatedItems = [...genreItems].sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0)).slice(0, 10);
  const familySafeItems = genreItems.filter((i) => !i.genres.includes('Ecchi') && !i.genres.includes('Horror')).slice(0, 10);

  return (
    <div className="min-h-screen bg-black pb-28 text-white">
      {/* Top Navigation Bar (Images 3 & 4 1-to-1) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-black/85 px-5 py-4 backdrop-blur-2xl sm:px-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronRight className="h-5 w-5 rotate-180 stroke-[2.4]" aria-hidden="true" />
        </button>
        <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
          {decodedGenre}
        </h1>
        <div className="w-11" aria-hidden="true" />
      </header>

      {/* Hero Banner Showcase (Image 3) */}
      <main className="mx-auto max-w-7xl px-5 pt-4 sm:px-8">
        {featured && (
          <section className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#1C1C1E] shadow-2xl">
            <div className="relative aspect-[16/9] w-full sm:aspect-[21/9]">
              <ArtworkDisplay
                imageUrl={heroBackdrop}
                alt={featured.title}
                artTheme={featured.artTheme}
                variant="hero"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />

              <div className="absolute right-6 bottom-6 left-6 flex flex-col items-start sm:right-10 sm:bottom-10 sm:left-10">
                <span className="mb-2 text-xs font-bold uppercase tracking-widest text-[#0A84FF]">
                  Featured in {decodedGenre}
                </span>
                <HeroTitle
                  title={featured.title}
                  logoUrl={logoUrl}
                  loading={!aioResolved}
                  align="left"
                  maxHeightClassName="max-h-[64px] sm:max-h-[88px]"
                  textClassName="text-3xl sm:text-5xl font-extrabold"
                  onLogoError={() => setAioLogoFailed(true)}
                />
                <p className="mt-2 text-xs font-semibold text-white/70 sm:text-sm">
                  {featured.mediaFormat === 'MOVIE' ? 'Movie' : 'Series'} · Anime · {decodedGenre}
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openPlayer(featured.id, 1, 1)}
                    className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black transition-transform hover:scale-105 active:scale-95"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play</span>
                  </button>
                  <Link
                    to={`/anime/${featured.id}`}
                    state={{ anime: featured }}
                    className="liquid-glass flex min-h-[44px] items-center rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:scale-105 active:scale-95"
                  >
                    More Details
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Horizontal Scrolling Rows (Image 3 & 4) */}
        <div className="mt-10 space-y-9">
          <GenrePosterShelf
            title={`Popular ${decodedGenre}`}
            items={popularItems}
          />
          <GenrePosterShelf
            title={`Top Rated ${decodedGenre}`}
            items={topRatedItems}
          />
          <GenrePosterShelf
            title={`Watch with Your Family`}
            items={familySafeItems.length > 0 ? familySafeItems : popularItems}
          />
        </div>
      </main>
    </div>
  );
}

function GenrePosterShelf({ title, items }: { title: string; items: AnimeEntry[] }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
          {title}
        </h3>
      </div>
      <div className="scrollbar-hide -mx-1 flex gap-4 overflow-x-auto px-1 pb-3">
        {items.map((item) => (
          <motion.div
            key={`${title}-${item.id}`}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className="w-[136px] shrink-0 sm:w-[164px]"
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
                  artTheme={item.artTheme}
                  variant="poster"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </div>
              <p className="mt-2 truncate text-sm font-bold tracking-tight text-white group-hover:text-[#0A84FF] sm:text-base">
                {item.title}
              </p>
              <p className="truncate text-xs font-semibold text-white/50">
                {item.genre || 'Anime'}
              </p>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
