import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search as SearchIcon, Mic, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AmbientColorBackdrop } from '../components/AmbientColorBackdrop';
import { APPLE_TV_GENRE_CATEGORIES } from '../utils/genreData';

export function BrowsePage() {
  const navigate = useNavigate();
  const { trendingAnime, heroAnime, userProfile, setProfileOpen, settings } =
    useAppState();
  const [query, setQuery] = useState('');

  const userInitials = useMemo(() => {
    const raw = (userProfile?.name || 'Guest').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return raw.slice(0, 2).toUpperCase() || 'GG';
  }, [userProfile?.name]);

  // Associate each genre card with distinct high-resolution artwork from our anime catalog
  const cardsWithArtwork = useMemo(() => {
    const usedIds = new Set<string>();

    return APPLE_TV_GENRE_CATEGORIES.map((category, index) => {
      const q = category.queryGenre.toLowerCase();

      // Find unused matching anime from trendingAnime
      let match = trendingAnime.find((item) => {
        if (usedIds.has(item.id)) return false;
        if (q === 'all') return true;
        return (
          item.genre?.toLowerCase() === q ||
          item.genres?.some((g) => g.toLowerCase() === q)
        );
      });

      // If no unused exact match, try any anime from trendingAnime that hasn't been used yet
      if (!match) {
        match = trendingAnime.find((item) => !usedIds.has(item.id));
      }

      // If all have been used, pick by modulo
      if (!match) {
        match = trendingAnime[index % (trendingAnime.length || 1)] || heroAnime[0];
      }

      if (match?.id) {
        usedIds.add(match.id);
      }

      const imageUrl =
        match?.posterUrl ||
        match?.bannerImage ||
        match?.heroUrl ||
        category.fallbackImage;

      return {
        ...category,
        imageUrl,
        artTheme: match?.artTheme,
      };
    });
  }, [trendingAnime, heroAnime]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const featuredTop = trendingAnime[0] || heroAnime[0];
  const featuredTopUrl =
    featuredTop?.bannerImage || featuredTop?.heroUrl || featuredTop?.posterUrl;
  const featuredTopColor =
    featuredTop?.coverColor || featuredTop?.artTheme?.accent;

  return (
    <div className="relative isolate min-h-screen bg-black pb-28 text-white">
      <AmbientColorBackdrop
        enabled={settings.dynamicAmbientColors}
        imageUrl={featuredTopUrl}
        fullPage={settings.fullPageAmbientColors}
        colorHex={featuredTopColor}
        intensity={settings.ambientColorIntensity}
        testId="browse-ambient-background"
      />
      {/* Sticky Top Header matching Apple TV Search/Browse (IMG_5590 1-to-1) */}
      <header className="sticky top-0 z-30 flex flex-col gap-3.5 bg-black/92 px-4 pt-4 pb-3.5 backdrop-blur-2xl sm:px-8 sm:pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl pl-14 sm:pl-16 min-[1400px]:pl-0">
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
            {userInitials}
          </motion.button>
        </div>

        {/* Pill Search Bar (IMG_5590 1-to-1) */}
        <form onSubmit={handleSearchSubmit} className="relative w-full">
          <div className="flex h-12 w-full items-center gap-3 rounded-full bg-[#1C1C1E] px-4 text-white shadow-xl ring-1 ring-white/15 transition-all focus-within:ring-2 focus-within:ring-[#0A84FF]">
            <SearchIcon className="h-5 w-5 shrink-0 text-white/50" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Shows, Movies, and More"
              aria-label="Shows, Movies, and More"
              className="flex-1 bg-transparent text-sm font-medium text-white placeholder-white/40 focus:outline-none sm:text-base"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Mic className="h-5 w-5 shrink-0 text-white/50" aria-hidden="true" />
            )}
          </div>
        </form>
      </header>

      {/* Main 3-Column Category Card Grid (IMG_5590 1-to-1) */}
      <main className="mx-auto max-w-7xl px-3 pt-4 sm:px-8 sm:pt-6">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4 md:gap-5">
          {cardsWithArtwork.map((card) => {
            const targetUrl = `/genre/${encodeURIComponent(card.slug)}`;

            return (
              <motion.div
                key={card.id}
                whileHover={{ scale: 1.025 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.16 }}
              >
                <Link
                  to={targetUrl}
                  aria-label={card.name}
                  className={`group relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-gradient-to-br ${card.gradientClass} shadow-xl ring-1 ring-white/10 transition-shadow duration-300 hover:ring-white/30 hover:shadow-2xl focus-visible:outline-2 focus-visible:outline-[#0A84FF] sm:rounded-3xl`}
                >
                  {/* High quality background anime artwork */}
                  {card.imageUrl ? (
                    <ArtworkDisplay
                      imageUrl={card.imageUrl}
                      alt={card.name}
                      artTheme={card.artTheme}
                      variant="poster"
                      className="absolute inset-0 h-full w-full object-cover opacity-90 transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  ) : null}

                  {/* Dark gradient overlay at the bottom exactly matching Apple TV */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent"
                  />

                  {/* Massive bold white text in the bottom left corner */}
                  <span className="absolute right-2 bottom-2.5 left-2.5 text-xs font-black leading-tight tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:right-4 sm:bottom-4 sm:left-4 sm:text-xl md:text-2xl">
                    {card.name}
                  </span>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
