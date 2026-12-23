import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, X } from 'lucide-react';

export interface PlayerAudioTrackItem {
  index: number;
  label: string;
  language?: string;
}

export interface PlayerAudioPanelProps {
  isOpen: boolean;
  onClose: () => void;
  audioTracks: PlayerAudioTrackItem[];
  selectedTrackIndex: number;
  onSelectTrack: (index: number) => void;
}

/**
 * Right-side slide-in Audio Tracks panel.
 * Displays ONLY real audio tracks exposed by hls.js or native video.audioTracks.
 */
export function PlayerAudioPanel({
  isOpen,
  onClose,
  audioTracks,
  selectedTrackIndex,
  onSelectTrack,
}: PlayerAudioPanelProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && audioTracks.length > 0 && (
        <motion.div
          key="player-audio-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Audio Tracks"
          className="pointer-events-auto absolute inset-0 z-[58] flex justify-end bg-black/50"
        >
          <motion.aside
            key="player-audio-sheet"
            initial={{ x: prefersReducedMotion ? 0 : '100%', opacity: prefersReducedMotion ? 0 : 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: prefersReducedMotion ? 0 : '100%', opacity: prefersReducedMotion ? 0 : 1 }}
            transition={{ duration: prefersReducedMotion ? 0.14 : 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={{
              paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
              paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
              paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
            }}
            className="flex h-full w-[58%] max-w-[440px] flex-col rounded-l-2xl border-l border-white/10 bg-[#0A0A0A]/96 pl-5 text-white shadow-2xl backdrop-blur-xl"
          >
            <div className="mb-4 flex shrink-0 items-center justify-between gap-4">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Audio Tracks
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close audio tracks"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {audioTracks.map((track) => {
                const selected = selectedTrackIndex === track.index;
                return (
                  <button
                    key={track.index}
                    type="button"
                    onClick={() => {
                      onSelectTrack(track.index);
                      onClose();
                    }}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-4 rounded-xl px-4 py-3 text-left transition-colors ${
                      selected
                        ? 'bg-white text-black'
                        : 'border border-white/8 bg-white/[0.04] text-white hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">
                        {track.label}
                      </p>
                      {track.language && (
                        <p
                          className={`mt-0.5 text-xs ${
                            selected ? 'text-black/65' : 'text-gray-400'
                          }`}
                        >
                          {track.language}
                        </p>
                      )}
                    </div>
                    {selected && (
                      <Check
                        className="h-5 w-5 shrink-0 text-black"
                        strokeWidth={2.5}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
