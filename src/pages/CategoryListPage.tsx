import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ArrowUpRight } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import type { AnimeEntry } from '../data/mockData';

export function CategoryListPage() {
  const getAnimeTitle = useAnimeTitleResolver();
  const [searchParams] = useSearchParams();
  const type = searchParams.get('type') || 'top10';
  const title = searchParams.get('title') || 'Top 10';

  const { trendingAnime, catalogMap } = useAppState();
  const [items, setItems] = useState<AnimeEntry[]>([]);

  useEffect(() => {
    let pool: AnimeEntry[] = [];
    const t = type.toLowerCase();
    if (t === 'top10') {
      pool = trendingAnime.slice(0, 10);
    } else if (t === 'tv') {
      pool = trendingAnime.filter((a) => a.mediaFormat !== 'MOVIE');
    } else if (t === 'movies') {
      pool = trendingAnime.filter((a) => a.mediaFormat === 'MOVIE');
    } else if (t === 'genre') {
      const g = searchParams.get('genre') || '';
      pool = trendingAnime.filter(
        (a) =>
          a.genres?.some((genre) => genre.toLowerCase() === g.toLowerCase()) ||
          a.genre?.toLowerCase() === g.toLowerCase()
      );
    } else {
      pool = trendingAnime.slice(0, 12);
    }

    if (pool.length === 0) {
      pool = Object.values(catalogMap).slice(0, 12);
    }
    setItems(pool);
  }, [type, searchParams, trendingAnime, catalogMap]);

  return (
    <div className="min-h-screen bg-black pb-20 text-white">
      {/* Top Bar with < Back & Centered Title */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-black/80 px-5 py-4 backdrop-blur-2xl sm:px-8">
        <Link
          to="/"
          aria-label="Go back to Home"
          className="liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-5 w-5 -translate-x-[1px] stroke-[2.3]" aria-hidden="true" />
        </Link>
        <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
          {title}
        </h1>
        <div className="w-11" aria-hidden="true" />
      </header>

      {/* Clean Apple TV List View (IMG_5550 1-to-1) */}
      <main className="mx-auto max-w-4xl px-5 pt-4 sm:px-8 sm:pt-6">
        <div className="divide-y divide-white/12">
          {items.map((item, idx) => {
            const rank = idx + 1;
            const subtitleText =
              item.genres?.[0] || item.genre || item.categoryLabel || 'Anime';

            return (
              <motion.div
                key={`cat-row-${item.id}`}
                whileHover={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}
                className="group py-3.5 first:pt-0 sm:py-4"
              >
                <Link
                  to={`/anime/${item.id}`}
                  state={{ anime: item }}
                  aria-label={`#${rank} ${getAnimeTitle(item)}`}
                  className="flex items-center gap-4 sm:gap-6"
                >
                  {/* Rank Number (for top10) or Thumbnail */}
                  <div className="flex shrink-0 items-center gap-4 sm:gap-6">
                    {type.toLowerCase() === 'top10' && (
                      <span className="w-8 text-right text-xl font-extrabold tracking-tight text-white/90 sm:text-2xl tabular-nums">
                        {rank}
                      </span>
                    )}
                    <div className="relative aspect-[2/3] w-14 overflow-hidden rounded-xl border border-white/15 bg-[#1C1C1E] sm:w-18">
                      <ArtworkDisplay
                        imageUrl={item.posterUrl}
                        alt={item.title}
                        anime={item}
                        artTheme={item.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  {/* Title & Subtitle */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-lg">
                      <AnimeTitleText anime={item} />
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-white/55 sm:text-sm">
                      {subtitleText}
                    </p>
                  </div>

                  {/* Disclosure Arrow */}
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/40 transition-colors group-hover:text-white">
                    <ArrowUpRight className="h-4 w-4 stroke-[2.3]" aria-hidden="true" />
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
