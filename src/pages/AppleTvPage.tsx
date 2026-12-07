import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Play, Tv } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { HeroTitle } from '../components/HeroTitle';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';

export function AppleTvPage() {
  const { trendingAnime, openPlayer } = useAppState();
  const tvShows = trendingAnime.filter((item) => item.mediaFormat !== 'MOVIE');
  const list = tvShows.length > 0 ? tvShows : trendingAnime;
  const featured = list[0];

  const [aioFeatured, setAioFeatured] = useState<AioMetaData | null>(null);
  const [aioFeaturedLogoFailed, setAioFeaturedLogoFailed] = useState(false);

  useEffect(() => {
    if (!featured?.id) {
      setAioFeatured(null);
      return;
    }
    const controller = new AbortController();
    setAioFeatured(null);
    setAioFeaturedLogoFailed(false);
    fetchAioMeta(featured.id, {
      title: featured.title,
      type: featured.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (!controller.signal.aborted) setAioFeatured(meta);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAioFeatured(null);
      });
    return () => controller.abort();
  }, [featured?.id, featured?.title, featured?.mediaFormat]);

  const featuredPoster = featured?.posterUrl || aioFeatured?.poster || '';
  const featuredLogoUrl =
    !aioFeaturedLogoFailed &&
    aioFeatured?.logo &&
    aioFeatured.logo.trim() &&
    aioFeatured.logo.trim() !== featuredPoster
      ? aioFeatured.logo.trim()
      : '';
  const featuredBackdropUrl =
    aioFeatured?.background ||
    featured?.bannerImage ||
    featured?.heroUrl ||
    featured?.posterUrl;


  return (
    <div className="min-h-screen bg-black pb-16 text-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between pt-5 pr-5 pb-4 pl-[72px] sm:pt-6 sm:pr-8 min-[1400px]:pl-8">
        <div className="flex items-center gap-2.5">
          <Tv className="h-7 w-7 text-white" aria-hidden="true" />
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            TV
          </h1>
        </div>
        <span className="text-xs font-semibold text-gray-400">
          Series & Simulcasts
        </span>
      </header>

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {featured && (
          <section className="relative min-h-[380px] overflow-hidden rounded-3xl border border-[#2C2C2E] bg-[#1C1C1E] sm:min-h-[440px]">
            <ArtworkDisplay
              imageUrl={
                featuredBackdropUrl ||
                featured.bannerImage ||
                featured.heroUrl ||
                featured.posterUrl
              }
              alt={featured.title}
              artTheme={featured.artTheme}
              variant="hero"
              className="absolute inset-0"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/10" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
            <div className="relative z-10 flex min-h-[380px] flex-col justify-end p-6 sm:min-h-[440px] sm:p-8">
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-[#0A84FF]">
                Featured TV Series
              </p>
              <HeroTitle
                title={featured.title}
                logoUrl={featuredLogoUrl}
                loading={!aioFeatured}
                align="left"
                maxHeightClassName="max-h-[76px] sm:max-h-[96px]"
                textClassName="text-3xl sm:text-5xl"
                onLogoError={() => setAioFeaturedLogoFailed(true)}
              />
              <p className="mt-2.5 max-w-xl line-clamp-2 text-sm text-gray-300">
                {featured.synopsis}
              </p>
              <div className="mt-5 flex items-center gap-3">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => openPlayer(featured.id, 1, 1)}
                  className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play</span>
                </motion.button>
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                  <Link
                    to={`/anime/${featured.id}`}
                    state={{ anime: featured }}
                    className="liquid-glass flex min-h-[44px] items-center rounded-full px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    More Details
                  </Link>
                </motion.div>
              </div>
            </div>
          </section>
        )}

        <section className="mt-9">
          <h2 className="mb-4 text-xl font-bold tracking-tight text-white sm:text-2xl">
            Trending TV Series
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {list.map((item) => (
              <motion.div
                key={item.id}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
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
                  <p className="mt-2 truncate text-sm font-bold tracking-tight text-white">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-gray-400">{item.categoryLabel}</p>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
