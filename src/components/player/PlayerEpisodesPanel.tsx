import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import type { EpisodeItem, SeasonData } from '../../types/anime';
import { formatEpisodeAirDate } from '../../utils/playerMetadata';

export interface PlayerEpisodesPanelProps {
  isOpen: boolean;
  onClose: () => void;
  seasons: SeasonData[];
  episodes: EpisodeItem[];
  currentSeasonNumber: number;
  currentEpisodeNumber: number;
  fallbackImageUrl?: string;
  /** Optional progress lookup (0..100) per season & episode for honest watched bars */
  getEpisodeProgress?: (seasonNumber: number, episodeNumber: number) => number;
  /** Optional watched check per season & episode */
  isEpisodeWatched?: (seasonNumber: number, episodeNumber: number) => boolean;
  onSelectEpisode: (seasonNumber: number, episodeNumber: number) => void;
}

export function PlayerEpisodesPanel({
  isOpen,
  onClose,
  seasons,
  episodes,
  currentSeasonNumber,
  currentEpisodeNumber,
  fallbackImageUrl,
  getEpisodeProgress,
  isEpisodeWatched,
  onSelectEpisode,
}: PlayerEpisodesPanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const currentEpisodeBtnRef = useRef<HTMLButtonElement | null>(null);

  const normalizedSeasons = useMemo<SeasonData[]>(() => {
    if (seasons.length > 0) return seasons;
    if (episodes.length > 0) {
      return [
        {
          seasonNumber: currentSeasonNumber,
          label:
            currentSeasonNumber === 0
              ? 'Specials'
              : `Season ${currentSeasonNumber}`,
          episodes,
        },
      ];
    }
    return [];
  }, [seasons, episodes, currentSeasonNumber]);

  const [activeSeasonNumber, setActiveSeasonNumber] = useState<number>(
    currentSeasonNumber
  );

  useEffect(() => {
    if (isOpen) {
      setActiveSeasonNumber(currentSeasonNumber);
    }
  }, [isOpen, currentSeasonNumber]);

  // Auto-scroll the currently playing episode into view when opening the panel
  useEffect(() => {
    if (!isOpen || activeSeasonNumber !== currentSeasonNumber) return;
    const rafId = window.requestAnimationFrame(() => {
      currentEpisodeBtnRef.current?.scrollIntoView({
        block: 'center',
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, activeSeasonNumber, currentSeasonNumber, currentEpisodeNumber, prefersReducedMotion]);

  const activeSeason =
    normalizedSeasons.find((s) => s.seasonNumber === activeSeasonNumber) ??
    normalizedSeasons[0];
  const visibleEpisodes = activeSeason?.episodes ?? episodes;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="player-episodes-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Episodes"
          className="pointer-events-auto absolute inset-0 z-[58] flex justify-end bg-black/45"
        >
          <motion.aside
            key="player-episodes-sheet"
            initial={{ x: prefersReducedMotion ? 0 : '100%', opacity: prefersReducedMotion ? 0 : 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: prefersReducedMotion ? 0 : '100%', opacity: prefersReducedMotion ? 0 : 1 }}
            transition={{ duration: prefersReducedMotion ? 0.14 : 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={{
              paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
              paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
              paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
            }}
            className="flex h-full w-[66%] max-w-[540px] flex-col rounded-l-2xl border-l border-white/10 bg-[#0A0A0A]/96 pl-5 shadow-2xl backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-4">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Episodes
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-white/10 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                Close
              </button>
            </div>

            {/* Season & Specials tabs */}
            {normalizedSeasons.length > 0 && (
              <div className="mt-4 flex shrink-0 gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {normalizedSeasons.map((season) => {
                  const selected =
                    season.seasonNumber ===
                    (activeSeason?.seasonNumber ?? currentSeasonNumber);
                  return (
                    <button
                      key={`${season.id ?? season.seasonNumber}-${season.label}`}
                      type="button"
                      onClick={() => setActiveSeasonNumber(season.seasonNumber)}
                      className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                        selected
                          ? 'bg-white text-black'
                          : 'border border-white/15 bg-transparent text-white hover:border-white/35'
                      }`}
                    >
                      {season.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Vertical scrollable episode cards */}
            <div className="mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {visibleEpisodes.length === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-xl border border-white/10 bg-[#111111] px-4 text-sm text-gray-400">
                  No episodes available for this season.
                </div>
              ) : (
                visibleEpisodes.map((ep) => {
                  const seasonNum =
                    activeSeason?.seasonNumber ?? currentSeasonNumber;
                  const isCurrent =
                    seasonNum === currentSeasonNumber &&
                    ep.number === currentEpisodeNumber;
                  const thumb = ep.imageUrl || fallbackImageUrl;
                  const airDateLabel = formatEpisodeAirDate(ep.airDate);
                  const progressPct = Math.max(
                    0,
                    Math.min(100, getEpisodeProgress?.(seasonNum, ep.number) ?? 0)
                  );
                  const watched = Boolean(
                    isEpisodeWatched?.(seasonNum, ep.number) || progressPct >= 90
                  );

                  return (
                    <button
                      key={`${seasonNum}-${ep.number}`}
                      ref={isCurrent ? currentEpisodeBtnRef : null}
                      type="button"
                      onClick={() => {
                        onSelectEpisode(seasonNum, ep.number);
                        onClose();
                      }}
                      className={`flex w-full gap-3 rounded-xl p-2 text-left transition-colors ${
                        isCurrent
                          ? 'border-2 border-white bg-white/[0.08]'
                          : 'border-2 border-transparent hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-[#111111] sm:w-40">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={ep.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-gray-500">
                            E{ep.number}
                          </div>
                        )}
                        <span className="absolute bottom-2 left-1.5 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                          S{seasonNum} E{ep.number}
                        </span>
                        {watched && (
                          <span
                            aria-label="Watched"
                            className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-black shadow"
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        )}
                        {progressPct > 0 && progressPct < 100 && (
                          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                            <div
                              className="h-full w-full origin-left bg-white"
                              style={{ transform: `scaleX(${progressPct / 100})` }}
                            />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 py-0.5">
                        <p className="line-clamp-1 text-sm font-bold text-white sm:text-base">
                          {ep.title || `Episode ${ep.number}`}
                        </p>
                        {airDateLabel && (
                          <p className="mt-0.5 text-xs text-gray-400">
                            {airDateLabel}
                          </p>
                        )}
                        {ep.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-snug text-gray-400 sm:text-sm">
                            {ep.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
