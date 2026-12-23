import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  onSelectEpisode,
}: PlayerEpisodesPanelProps) {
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
          transition={{ duration: 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Episodes"
          className="pointer-events-auto absolute inset-0 z-[58] flex justify-end bg-black/60 backdrop-blur-sm"
        >
          <motion.aside
            key="player-episodes-sheet"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[70%] max-w-[560px] flex-col rounded-l-2xl border-l border-white/10 bg-[#0A0A0A] p-5 shadow-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-4">
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Episodes
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/10 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                Close
              </button>
            </div>

            {/* Season tabs */}
            {normalizedSeasons.length > 0 && (
              <div className="mt-4 flex shrink-0 gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {normalizedSeasons.map((season) => {
                  const selected =
                    season.seasonNumber === (activeSeason?.seasonNumber ?? currentSeasonNumber);
                  return (
                    <button
                      key={`${season.id ?? season.seasonNumber}-${season.label}`}
                      type="button"
                      onClick={() => setActiveSeasonNumber(season.seasonNumber)}
                      className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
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

                  return (
                    <button
                      key={`${seasonNum}-${ep.number}`}
                      type="button"
                      onClick={() => {
                        onSelectEpisode(seasonNum, ep.number);
                        onClose();
                      }}
                      className={`flex w-full gap-3 rounded-xl p-2 text-left transition-colors ${
                        isCurrent
                          ? 'border-2 border-white bg-white/[0.06]'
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
                        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/75 px-2 py-0.5 text-xs font-bold text-white backdrop-blur-sm">
                          S{seasonNum} E{ep.number}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 py-0.5">
                        <p className="line-clamp-1 text-base font-bold text-white">
                          {ep.title || `Episode ${ep.number}`}
                        </p>
                        {airDateLabel && (
                          <p className="mt-0.5 text-xs text-gray-400">
                            {airDateLabel}
                          </p>
                        )}
                        {ep.description && (
                          <p className="mt-1 line-clamp-2 text-sm leading-snug text-gray-400">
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
