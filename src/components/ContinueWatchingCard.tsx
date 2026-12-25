import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Info, MoreHorizontal, Play, Trash2 } from 'lucide-react';
import { ArtworkDisplay } from './ArtworkDisplay';
import { useAnimeTitleResolver } from './AnimeTitleText';
import { useAppState } from '../context/AppStateContext';
import { useLongPress } from '../hooks/useLongPress';
import {
  normalizeMediaType,
  useResolvedArtwork,
  type ArtworkResolveRequest,
} from '../services/artworkResolver';
import { isUnreleasedStatus } from '../utils/seasonMedia';
import type { ContinueWatchingCardItem } from '../utils/continueWatchingData';

interface ContinueWatchingCardProps {
  item: ContinueWatchingCardItem;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  compact?: boolean;
}

export function ContinueWatchingCard({
  item,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  compact = false,
}: ContinueWatchingCardProps) {
  const navigate = useNavigate();
  const getAnimeTitle = useAnimeTitleResolver();
  const {
    openPlayer,
    markContinueEpisodeWatched,
    removeAnimeHistory,
    getAnimeById,
    openCollectibleCard,
    anyModalOpen,
  } = useAppState();
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  const cardAnime = useMemo(
    () => item.anime ?? getAnimeById(item.animeId),
    [item.anime, item.animeId, getAnimeById]
  );

  const longPress = useLongPress({
    disabled: anyModalOpen || isMenuOpen || !item.animeId,
    onLongPress: (el) => {
      openCollectibleCard(cardAnime, el);
    },
  });

  const displayTitle = item.anime ? getAnimeTitle(item.anime) : item.title;
  const numericId = Number(item.animeId);
  const anilistId =
    item.anime?.anilistId ??
    (Number.isSafeInteger(numericId) && numericId > 0 ? numericId : undefined);

  const artworkRequest = useMemo<ArtworkResolveRequest | null>(() => {
    if (!item.animeId) return null;
    if (item.logoUrl && item.backdropUrl && item.backdropUrl !== item.posterUrl) {
      return null;
    }
    const format = item.isMovie
      ? 'MOVIE'
      : item.anime?.mediaFormat || item.anime?.rawFormat || 'TV';
    return {
      selectedAnimeId: item.animeId,
      selectedSeasonNumber: item.isMovie ? 1 : item.season,
      selectedMediaType: normalizeMediaType(format),
      tmdbId: item.anime?.tmdbId,
      anilistId,
      malId: item.anime?.malId,
      kitsuId: item.anime?.kitsuId,
      anikuraId: item.anime?.anikuraId,
      title: item.anime?.title || item.title,
      nativeTitle: item.anime?.nativeTitle,
      year: item.anime?.releaseYear,
      format,
      isUnreleased: Boolean(item.anime?.isUpcoming || isUnreleasedStatus(item.anime?.status)),
    };
  }, [
    item.animeId,
    item.anime?.tmdbId,
    item.anime?.malId,
    item.anime?.kitsuId,
    item.anime?.anikuraId,
    item.anime?.title,
    item.anime?.nativeTitle,
    item.anime?.releaseYear,
    item.anime?.mediaFormat,
    item.anime?.rawFormat,
    item.logoUrl,
    item.backdropUrl,
    item.posterUrl,
    item.isMovie,
    item.season,
    item.title,
    anilistId,
  ]);

  const resolvedArtwork = useResolvedArtwork(artworkRequest);

  const resolvedBackdrop =
    resolvedArtwork.heroUrl ||
    item.backdropUrl ||
    resolvedArtwork.posterUrl ||
    item.posterUrl;
  const resolvedLogo =
    item.logoUrl || (!logoImgFailed ? resolvedArtwork.logoUrl : null) || undefined;

  const seasonEpisodeCount = item.anime?.seasons?.find(
    (s) => s.seasonNumber === item.season
  )?.episodes?.length;
  const effectiveTotalEpisodes =
    item.totalEpisodes ??
    (typeof seasonEpisodeCount === 'number' && seasonEpisodeCount > 0
      ? seasonEpisodeCount
      : item.anime?.totalEpisodes);
  const hasNextSeason = Boolean(
    item.anime?.seasons?.some(
      (s) =>
        s.seasonNumber === item.season + 1 &&
        ((typeof s.episodeCount === 'number' && s.episodeCount > 0) ||
          (Array.isArray(s.episodes) && s.episodes.length > 0))
    )
  );

  return (
    <div
      className="relative"
      data-testid={`continue-card-${item.animeId}`}
      data-cw-card-menu
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-[18px] border border-white/10 bg-[#0A0A0A] shadow-[0_14px_34px_rgba(0,0,0,0.55)] ring-1 ring-white/8 ring-inset transition-shadow duration-300 hover:shadow-[0_18px_42px_rgba(0,0,0,0.72)]">
        <button
          type="button"
          onClick={(e) => {
            if (longPress.shouldSuppressClick()) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            openPlayer(
              item.animeId,
              item.season,
              item.episodeNumber,
              item.resumeTime
            );
          }}
          {...longPress.bind}
          aria-label={`Continue watching ${displayTitle} ${item.label}. Long press for collectible card.`}
          className="no-cover-callout group relative block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <ArtworkDisplay
            imageUrl={resolvedBackdrop}
            alt={displayTitle}
            anime={item.anime}
            artTheme={item.artTheme}
            variant="hero"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.035]"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 via-48% to-black/10"
          />

          {/* Subtle Apple TV inner top specular rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[17px]"
            style={{
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16)',
            }}
          />

          {/* Centered transparent anime title logo with crisp white text fallback */}
          <div className="pointer-events-none absolute inset-x-5 top-3 bottom-11 flex items-center justify-center">
            {resolvedLogo && !logoImgFailed ? (
              <img
                src={resolvedLogo}
                alt={displayTitle}
                referrerPolicy="no-referrer"
                onError={() => {
                  setLogoImgFailed(true);
                  resolvedArtwork.reportLogoError();
                }}
                className="h-auto max-h-[80%] w-auto max-w-[80%] object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.88)]"
              />
            ) : (
              <span
                className={`line-clamp-2 text-center font-black tracking-tight text-balance text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] ${
                  compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
                }`}
              >
                {displayTitle}
              </span>
            )}
          </div>

          {/* Bottom-left play icon + progress bar + concise label */}
          <div className="absolute right-12 bottom-3 left-3.5 flex min-w-0 items-center gap-2 sm:bottom-3.5 sm:left-4 sm:gap-2.5">
            <Play
              className="h-3.5 w-3.5 shrink-0 fill-white text-white sm:h-4 sm:w-4"
              aria-hidden="true"
            />
            <div
              aria-hidden="true"
              className="h-1 w-10 shrink-0 overflow-hidden rounded-full bg-white/25 sm:w-14"
            >
              <div
                className="h-full rounded-full bg-white transition-all"
                style={{ width: `${Math.max(0, Math.min(100, item.progressPct))}%` }}
              />
            </div>
            <span className="min-w-0 truncate text-[12px] font-semibold tracking-tight text-white/95 tabular-nums sm:text-[13px]">
              {item.label}
            </span>
          </div>
        </button>

        {/* Bottom-right three-dots menu button (44px+ touch target) */}
        <button
          type="button"
          aria-label={`Options for ${displayTitle}`}
          aria-expanded={isMenuOpen}
          data-testid={`continue-menu-trigger-${item.animeId}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
          className="absolute right-1 bottom-1 z-20 flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15 hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            role="menu"
            data-testid={`continue-menu-popover-${item.animeId}`}
            className="absolute right-1.5 bottom-13 z-50 w-48 overflow-hidden rounded-2xl border border-white/12 bg-[#0C0C0E]/95 p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                navigate(`/anime/${item.animeId}`, {
                  state: item.anime ? { anime: item.anime } : undefined,
                });
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Info className="h-4 w-4 shrink-0 text-white/80" />
              <span>Details</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                markContinueEpisodeWatched({
                  animeId: item.animeId,
                  season: item.season,
                  episodeNumber: item.episodeNumber,
                  totalEpisodes: effectiveTotalEpisodes,
                  isMovie: item.isMovie,
                  durationSeconds: item.durationSeconds,
                  title: displayTitle,
                  heroUrl: resolvedBackdrop,
                  posterUrl: item.posterUrl,
                  logoUrl: resolvedLogo,
                  hasNextSeason,
                });
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Check className="h-4 w-4 shrink-0 text-white/80" />
              <span>Mark as watched</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                removeAnimeHistory(item.animeId);
              }}
              className="mt-0.5 flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border-t border-white/10 px-3 text-left text-xs font-semibold text-rose-400 transition-colors hover:bg-white/10"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>Remove</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
