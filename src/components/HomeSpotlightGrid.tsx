import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Tv } from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { ArtworkDisplay } from './ArtworkDisplay';
import { HeroTitle } from './HeroTitle';
import { useAppState } from '../context/AppStateContext';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { deriveSpotlightCallout } from '../utils/homeCarousels';

interface SpotlightCardProps {
  anime: AnimeEntry;
  index: number;
  categoryLabel: string;
}

function SpotlightCard({ anime, index, categoryLabel }: SpotlightCardProps) {
  const { settings } = useAppState();
  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const [logoFailed, setLogoFailed] = useState(false);

  const knownPosters = [anime.posterUrl, anime.anikuraPoster, anime.anilistPoster]
    .map((u) => u?.trim())
    .filter((u): u is string => Boolean(u));
  const rawLogo = anime.logoUrl?.trim();
  const logoUrl =
    rawLogo && !knownPosters.includes(rawLogo) && !logoFailed ? rawLogo : null;
  const posterUrl = anime.anikuraPoster || anime.posterUrl || anime.anilistPoster;
  const callout = deriveSpotlightCallout(anime, index, categoryLabel);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.035, 0.24) }}
      whileTap={{ scale: 0.98 }}
      className="w-[210px] shrink-0 snap-start sm:w-[230px]"
    >
      <Link
        to={`/anime/${anime.id}`}
        state={{ anime }}
        aria-label={`${displayTitle} — ${callout.callout}`}
        className="group relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-zinc-900 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
      >
        <ArtworkDisplay
          imageUrl={posterUrl}
          alt={displayTitle}
          anime={anime}
          artTheme={anime.artTheme}
          variant="poster"
          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
        />

        {/* Deep cinematic bottom gradient scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/75 via-45% to-transparent"
        />

        {/* Editorial Bottom-Left Content Lockup */}
        <div className="absolute right-4 bottom-4 left-4 flex flex-col items-start text-left">
          <span className="mb-2 inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-tight text-white backdrop-blur-md">
            {callout.kicker}
          </span>

          <HeroTitle
            title={displayTitle}
            logoUrl={logoUrl}
            mediaFormat={anime.mediaFormat || anime.rawFormat}
            align="left"
            maxHeightClassName="max-h-[48px] sm:max-h-[54px]"
            textClassName="text-2xl sm:text-3xl"
            onLogoError={() => setLogoFailed(true)}
          />

          <div className="mt-1.5 flex items-center gap-1.5 text-[12px] font-semibold tracking-tight text-white/90">
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/18 text-white">
              <Tv className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span className="truncate">{callout.metaLine}</span>
          </div>

          <p className="mt-1 text-[13px] font-bold tracking-tight text-white">
            {callout.callout}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

interface HomeSpotlightGridProps {
  id: string;
  title: string;
  categoryLabel: string;
  seeAllTo?: string;
  items: AnimeEntry[];
}

export function HomeSpotlightGrid({
  id,
  title,
  categoryLabel,
  seeAllTo,
  items,
}: HomeSpotlightGridProps) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={id}>
      <div className="px-4 sm:px-6">
        {seeAllTo ? (
          <Link
            to={seeAllTo}
            className="group mb-3 inline-flex items-center gap-1 text-left focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <h2
              id={id}
              className="text-[28px] leading-tight font-bold tracking-tight text-white"
            >
              {title}
            </h2>
            <ChevronRight
              className="h-6 w-6 text-white/60 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
              aria-hidden="true"
            />
          </Link>
        ) : (
          <h2
            id={id}
            className="mb-3 text-[28px] leading-tight font-bold tracking-tight text-white"
          >
            {title}
          </h2>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hidden px-4 pb-2 sm:px-6">
        {items.map((anime, index) => (
          <SpotlightCard
            key={`${id}-${anime.id}`}
            anime={anime}
            index={index}
            categoryLabel={categoryLabel}
          />
        ))}
      </div>
    </section>
  );
}
