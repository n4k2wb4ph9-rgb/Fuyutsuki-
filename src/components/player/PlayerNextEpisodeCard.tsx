import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Play, X } from 'lucide-react';

export interface PlayerNextEpisodeCardProps {
  visible: boolean;
  compact?: boolean;
  episodeNumber: number;
  title: string;
  stillUrl?: string;
  /** True when settings.autoplayNext is ON and countdown has not been cancelled */
  autoAdvanceActive: boolean;
  /** 0..1 progress of the countdown bar (1 = full, 0 = firing next episode) */
  countdownProgress: number;
  secondsRemaining: number;
  hudOffsetBottomClass: string;
  onPlayNow: () => void;
  onCancel: () => void;
}

export function PlayerNextEpisodeCard({
  visible,
  compact = false,
  episodeNumber,
  title,
  stillUrl,
  autoAdvanceActive,
  countdownProgress,
  secondsRemaining,
  hudOffsetBottomClass,
  onPlayNow,
  onCancel,
}: PlayerNextEpisodeCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`player-next-ep-${episodeNumber}`}
          initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 14, scale: prefersReducedMotion ? 1 : 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: prefersReducedMotion ? 0 : 10, scale: prefersReducedMotion ? 1 : 0.96 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.24, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          style={{ right: 'max(1.5rem, env(safe-area-inset-right))' }}
          className={`pointer-events-auto absolute z-[44] overflow-hidden rounded-2xl border border-white/15 bg-[#0A0A0A]/94 text-white shadow-2xl backdrop-blur-xl ${
            compact ? 'w-[min(264px,70vw)]' : 'w-[min(320px,82vw)]'
          } ${hudOffsetBottomClass}`}
        >
          <div className={`flex items-center ${compact ? 'gap-2.5 p-2' : 'gap-3 p-2.5'}`}>
            {stillUrl ? (
              <img
                src={stillUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className={`aspect-video shrink-0 rounded-lg bg-[#111111] object-cover ${
                  compact ? 'w-16' : 'w-24'
                }`}
              />
            ) : (
              <div
                className={`flex aspect-video shrink-0 items-center justify-center rounded-lg bg-[#161616] text-xs font-bold text-gray-400 ${
                  compact ? 'w-16' : 'w-24'
                }`}
              >
                EP {episodeNumber}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                {autoAdvanceActive
                  ? `Next episode in ${Math.max(0, Math.ceil(secondsRemaining))}s`
                  : 'Up Next'}
              </p>
              <p className={`mt-0.5 line-clamp-1 font-bold text-white ${compact ? 'text-xs' : 'text-sm'}`}>
                EP {episodeNumber} · {title}
              </p>
              <div className={`${compact ? 'mt-1.5' : 'mt-2'} flex items-center gap-2`}>
                <button
                  type="button"
                  onClick={onPlayNow}
                  className={`inline-flex items-center gap-1.5 rounded-lg bg-white font-bold text-black transition-transform active:scale-95 ${
                    compact ? 'min-h-[28px] px-2.5 py-1 text-[11px]' : 'min-h-[32px] px-3 py-1 text-xs'
                  }`}
                >
                  <Play className="h-3.5 w-3.5 fill-black" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Cancel next episode"
                  className={`inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/8 text-xs font-semibold text-white/90 transition-colors hover:bg-white/15 ${
                    compact ? 'min-h-[28px] px-2' : 'min-h-[32px] px-2.5'
                  }`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {autoAdvanceActive && (
            <div className="h-1 w-full bg-white/15">
              <div
                className="h-full w-full origin-left bg-white will-change-transform"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, countdownProgress))})`,
                }}
              />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
