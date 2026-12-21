import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import { Check, ChevronLeft, Film, Play, Plus, Share, Tv } from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { useAppState } from '../context/AppStateContext';
import { getNextHeroIndex } from '../utils/catalog';
import { getAnimeArtworkUrl, getAnimeDisplayTitle } from '../utils/animePresentation';
import { deriveRatingBoxLabel } from '../utils/detailFormatters';
import { HOME_HERO_ROTATION_INTERVAL_MS } from '../utils/homeCarousels';

interface HomeHeroSectionProps {
  slides: AnimeEntry[];
}

export function HomeHeroSection({ slides }: HomeHeroSectionProps) {
  const navigate = useNavigate();
  const {
    watchHistory,
    openPlayer,
    isInLibrary,
    toggleLibrary,
    setSidebarOpen,
    showToast,
    settings,
  } = useAppState();

  const heroSlides = slides.slice(0, 5);
  const [heroIndex, setHeroIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});

  const safeIndex = heroSlides.length > 0 ? heroIndex % heroSlides.length : 0;
  const activeHero = heroSlides[safeIndex];

  useEffect(() => {
    if (heroSlides.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => getNextHeroIndex(prev, heroSlides.length, 'next'));
    }, HOME_HERO_ROTATION_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, isPaused, safeIndex]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    setIsPaused(false);
    if (heroSlides.length <= 1) return;
    if (info.offset.x < -55 || info.velocity.x < -380) {
      setHeroIndex((prev) => getNextHeroIndex(prev, heroSlides.length, 'next'));
    } else if (info.offset.x > 55 || info.velocity.x > 380) {
      setHeroIndex((prev) => getNextHeroIndex(prev, heroSlides.length, 'prev'));
    }
  };

  if (!activeHero) {
    return (
      <section
        aria-label="Featured"
        className="relative w-full h-[78dvh] min-h-[620px] max-h-[860px] overflow-hidden bg-black"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_top,#000_0%,rgba(0,0,0,0.78)_28%,rgba(0,0,0,0.18)_62%,transparent_100%)]"
        />
      </section>
    );
  }

  const displayTitle = getAnimeDisplayTitle(activeHero, settings.titleLanguage);
  const nativeTitle = activeHero.nativeTitle?.trim();
  const showNativeSubtitle =
    Boolean(nativeTitle) &&
    nativeTitle!.toLowerCase() !== displayTitle.toLowerCase();

  const rawBackdrop =
    activeHero.anikuraBanner ||
    activeHero.bannerImage ||
    activeHero.heroUrl ||
    activeHero.posterUrl;
  const heroImageUrl = getAnimeArtworkUrl(
    activeHero,
    settings.artworkStyle,
    'hero',
    rawBackdrop
  );
  const showHeroImage = Boolean(heroImageUrl && !failedImages[heroImageUrl]);

  const knownPosterUrls = [
    activeHero.posterUrl,
    activeHero.anikuraPoster,
    activeHero.anilistPoster,
  ]
    .map((u) => u?.trim())
    .filter((u): u is string => Boolean(u));
  const rawLogo = activeHero.logoUrl?.trim();
  const validLogoUrl =
    rawLogo && !knownPosterUrls.includes(rawLogo) && !failedLogos[rawLogo]
      ? rawLogo
      : undefined;

  const isMovie =
    activeHero.mediaFormat === 'MOVIE' ||
    activeHero.rawFormat?.toUpperCase() === 'MOVIE';
  const primaryGenre = (activeHero.genres ?? [])
    .map((g) => g.trim())
    .find(
      (g) =>
        Boolean(g) &&
        g.toLowerCase() !== 'anime' &&
        g.toLowerCase() !== 'animation'
    );
  const metaText = [
    isMovie ? 'Movie' : 'TV Show',
    'Anime',
    primaryGenre,
  ]
    .filter(Boolean)
    .join(' · ');
  const ratingLabel = deriveRatingBoxLabel(activeHero.rating);
  const showRatingPill =
    Boolean(ratingLabel) && ratingLabel !== 'UNRATED' && ratingLabel !== 'NR';

  const historyRec = watchHistory.find((rec) => rec.animeId === activeHero.id);
  const saved = isInLibrary(activeHero.id);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      setSidebarOpen(true);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/anime/${activeHero.id}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: displayTitle, url: shareUrl });
        return;
      } catch {
        // Ignore cancelled share sheets and fall back to clipboard.
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Copied link for ${displayTitle}`);
    } catch {
      showToast(`Ready to share ${displayTitle}`);
    }
  };

  const openDetail = () => {
    navigate(`/anime/${activeHero.id}`, { state: { anime: activeHero } });
  };

  return (
    <section
      aria-label={`Featured: ${displayTitle}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative w-full h-[78dvh] min-h-[620px] max-h-[860px] overflow-hidden bg-black"
    >
      {/* Top Floating Glass Controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),1rem)] sm:px-6">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={handleBack}
          aria-label="Go back or open menu"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-6 w-6 -translate-x-[1px] stroke-[2.3]" aria-hidden="true" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => void handleShare()}
          aria-label={`Share ${displayTitle}`}
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <Share className="h-[18px] w-[18px] stroke-[2.2]" aria-hidden="true" />
        </motion.button>
      </div>

      {/* Full-Bleed Swipeable Background Image */}
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={activeHero.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          drag={heroSlides.length > 1 ? 'x' : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.16}
          onDragStart={() => setIsPaused(true)}
          onDragEnd={handleDragEnd}
          onClick={openDetail}
          className="absolute inset-0 cursor-pointer touch-pan-y bg-black"
          style={{ touchAction: 'pan-y' }}
        >
          {showHeroImage && heroImageUrl && (
            <img
              src={heroImageUrl}
              alt={displayTitle}
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [heroImageUrl]: true }))
              }
              className="absolute inset-0 h-full w-full object-cover object-[center_20%]"
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Apple TV+ Bottom Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,#000_0%,rgba(0,0,0,0.78)_28%,rgba(0,0,0,0.18)_62%,transparent_100%)]"
      />

      {/* Bottom-Aligned Center Content Stack */}
      <div className="pointer-events-none relative z-20 mx-auto flex h-full max-w-2xl flex-col items-center justify-end px-5 pb-7 text-center sm:pb-9">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeHero.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex w-full flex-col items-center"
          >
            <button
              type="button"
              onClick={openDetail}
              aria-label={`Open ${displayTitle}`}
              className="pointer-events-auto flex w-full flex-col items-center focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
            >
              {validLogoUrl ? (
                <img
                  src={validLogoUrl}
                  alt={displayTitle}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedLogos((prev) => ({ ...prev, [validLogoUrl]: true }))
                  }
                  className="max-h-[150px] max-w-[80%] object-contain drop-shadow-2xl"
                />
              ) : (
                <h1 className="max-w-[90%] text-balance text-4xl leading-[0.98] font-black tracking-tight text-white drop-shadow-2xl sm:text-6xl">
                  {displayTitle}
                </h1>
              )}

              {showNativeSubtitle && (
                <span className="mt-1.5 text-xs font-semibold tracking-wide text-white/80 drop-shadow sm:text-sm">
                  {nativeTitle}
                </span>
              )}
            </button>

            {/* Metadata Row */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-white/95 sm:text-base">
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
              >
                {isMovie ? (
                  <Film className="h-3 w-3" />
                ) : (
                  <Tv className="h-3 w-3" />
                )}
              </span>
              <span>{metaText}</span>
              {showRatingPill && (
                <span className="rounded-[4px] border border-white/55 px-1.5 py-[1px] text-[10px] leading-tight font-bold tracking-wider text-white/90 uppercase">
                  {ratingLabel}
                </span>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Action Row: White Pill Play + Circular Glass '+' */}
        <div className="pointer-events-auto mt-4 flex items-center justify-center gap-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() =>
              openPlayer(
                activeHero.id,
                historyRec?.season || 1,
                historyRec?.episodeNumber ?? historyRec?.episode ?? 1,
                historyRec?.currentTime
              )
            }
            className="flex items-center justify-center gap-2.5 rounded-full bg-white px-8 py-3.5 text-[16px] font-bold text-black shadow-xl transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Play</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => toggleLibrary(activeHero.id, displayTitle)}
            aria-pressed={saved}
            aria-label={
              saved
                ? `Remove ${displayTitle} from Library`
                : `Add ${displayTitle} to Library`
            }
            className="flex h-[52px] w-[52px] items-center justify-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
          >
            {saved ? (
              <Check className="h-6 w-6 stroke-[2.4]" aria-hidden="true" />
            ) : (
              <Plus className="h-6 w-6 stroke-[2.3]" aria-hidden="true" />
            )}
          </motion.button>
        </div>

        {/* Pager Dots (max 5) */}
        {heroSlides.length > 1 && (
          <div
            role="tablist"
            aria-label="Featured slides"
            className="pointer-events-auto mt-4 flex items-center justify-center gap-1.5"
          >
            {heroSlides.map((slide, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Slide ${idx + 1}: ${getAnimeDisplayTitle(slide, settings.titleLanguage)}`}
                  onClick={() => setHeroIndex(idx)}
                  className="flex h-5 items-center justify-center px-0.5 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                >
                  <span
                    className={`block h-[6px] rounded-full transition-all duration-300 ${
                      active ? 'w-[22px] bg-white' : 'w-[6px] bg-white/35'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
