import { AnimatePresence, motion } from 'framer-motion';
import { Check, X } from 'lucide-react';

export interface PlayerAudioTrackItem {
  index: number;
  label: string;
  language?: string;
}

export interface PlayerAudioPanelProps {
  isOpen: boolean;
  onClose: () => void;
  audioMode: 'SUB' | 'DUB';
  onAudioModeChange?: (mode: 'SUB' | 'DUB') => void;
  hlsTracks: PlayerAudioTrackItem[];
  selectedHlsTrack: number;
  onSelectHlsTrack: (index: number) => void;
}

export function PlayerAudioPanel({
  isOpen,
  onClose,
  audioMode,
  onAudioModeChange,
  hlsTracks,
  selectedHlsTrack,
  onSelectHlsTrack,
}: PlayerAudioPanelProps) {
  const hasHlsTracks = hlsTracks.length > 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="player-audio-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Audio Tracks"
          className="pointer-events-auto absolute inset-0 z-[60] flex items-end bg-black/60 backdrop-blur-sm"
        >
          <motion.div
            key="player-audio-sheet"
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-t-2xl border border-white/10 bg-[#0A0A0A]/95 p-6 shadow-2xl backdrop-blur-xl sm:m-6 sm:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Audio Tracks
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close audio tracks"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <div className="max-h-[55dvh] space-y-2 overflow-y-auto pr-1">
              {hasHlsTracks ? (
                hlsTracks.map((track) => {
                  const selected = selectedHlsTrack === track.index;
                  return (
                    <button
                      key={track.index}
                      type="button"
                      onClick={() => {
                        onSelectHlsTrack(track.index);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-4 rounded-xl px-4 py-3 text-left transition-colors ${
                        selected
                          ? 'bg-white text-black'
                          : 'border border-transparent bg-transparent text-white hover:bg-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold">
                          {track.label}
                        </p>
                        <p
                          className={`mt-0.5 text-sm ${
                            selected ? 'text-black/65' : 'text-gray-400'
                          }`}
                        >
                          {track.language || 'Default audio'}
                        </p>
                      </div>
                      {selected && (
                        <Check
                          className="h-5 w-5 shrink-0 text-black"
                          strokeWidth={2.5}
                        />
                      )}
                    </button>
                  );
                })
              ) : (
                <>
                  {(
                    [
                      {
                        mode: 'SUB' as const,
                        label: 'Japanese Original (SUB)',
                        subtitle: 'Japanese',
                      },
                      {
                        mode: 'DUB' as const,
                        label: 'English Dub (DUB)',
                        subtitle: 'English',
                      },
                    ]
                  ).map((item) => {
                    const selected = audioMode === item.mode;
                    return (
                      <button
                        key={item.mode}
                        type="button"
                        onClick={() => {
                          onAudioModeChange?.(item.mode);
                          onClose();
                        }}
                        className={`flex w-full items-center justify-between gap-4 rounded-xl px-4 py-3 text-left transition-colors ${
                          selected
                            ? 'bg-white text-black'
                            : 'border border-transparent bg-transparent text-white hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-base font-bold">
                            {item.label}
                          </p>
                          <p
                            className={`mt-0.5 text-sm ${
                              selected ? 'text-black/65' : 'text-gray-400'
                            }`}
                          >
                            {item.subtitle}
                          </p>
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
                </>
              )}

              {/* When HLS exposes multiple tracks, still provide SUB/DUB stream switcher */}
              {hasHlsTracks && onAudioModeChange && (
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Stream Source Language
                  </p>
                  <div className="flex gap-2">
                    {(['SUB', 'DUB'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          onAudioModeChange(mode);
                          onClose();
                        }}
                        className={`flex-1 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                          audioMode === mode
                            ? 'border-white bg-white text-black'
                            : 'border-white/15 bg-[#111111] text-white hover:border-white/30'
                        }`}
                      >
                        {mode === 'SUB' ? 'Japanese (SUB)' : 'English (DUB)'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
