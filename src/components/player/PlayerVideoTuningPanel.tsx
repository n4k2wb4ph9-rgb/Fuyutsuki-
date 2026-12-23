import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  DEFAULT_VIDEO_TUNING,
  type VideoTuningSettings,
} from '../../utils/settingsData';

export interface PlayerVideoTuningPanelProps {
  isOpen: boolean;
  onClose: () => void;
  tuning: VideoTuningSettings;
  onChangeTuning: (next: VideoTuningSettings) => void;
}

export function PlayerVideoTuningPanel({
  isOpen,
  onClose,
  tuning,
  onChangeTuning,
}: PlayerVideoTuningPanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const brightness = tuning.brightness ?? 100;
  const contrast = tuning.contrast ?? 100;
  const saturation = tuning.saturation ?? 100;

  const updateSlider = (
    key: 'brightness' | 'contrast' | 'saturation',
    value: number
  ) => {
    onChangeTuning({
      ...tuning,
      outputPreset: 'custom',
      [key]: value,
    });
  };

  const handleReset = () => {
    onChangeTuning({
      ...DEFAULT_VIDEO_TUNING,
      brightness: 100,
      contrast: 100,
      saturation: 100,
    });
  };

  const sliders: Array<{
    key: 'brightness' | 'contrast' | 'saturation';
    label: string;
    value: number;
    min: number;
    max: number;
  }> = [
    { key: 'brightness', label: 'Brightness', value: brightness, min: 50, max: 150 },
    { key: 'contrast', label: 'Contrast', value: contrast, min: 50, max: 150 },
    { key: 'saturation', label: 'Saturation', value: saturation, min: 0, max: 200 },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="player-video-tuning-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Video adjustments"
          className="pointer-events-auto absolute inset-0 z-[58] flex justify-end bg-black/45"
        >
          <motion.aside
            key="player-video-tuning-sheet"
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
            className="flex h-full w-[58%] max-w-[460px] flex-col rounded-l-2xl border-l border-white/10 bg-[#0A0A0A]/96 pl-5 text-white shadow-2xl backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-3">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Video
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[40px] rounded-lg border border-white/12 bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white/90 transition-colors hover:border-white/30 hover:text-white active:scale-95"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-lg border border-white/12 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 active:scale-95"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Live CSS filter sliders */}
            <div className="mt-5 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Picture Adjustments
                </h3>
                {sliders.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl border border-white/10 bg-[#111111]/70 px-4 py-3"
                  >
                    <div className="mb-2 flex items-center justify-between text-sm">
                      <label htmlFor={`video-tune-${item.key}`} className="font-semibold text-white">
                        {item.label}
                      </label>
                      <span className="font-semibold tabular-nums text-gray-300">
                        {item.value}%
                      </span>
                    </div>
                    <input
                      id={`video-tune-${item.key}`}
                      type="range"
                      min={item.min}
                      max={item.max}
                      step={1}
                      value={item.value}
                      onChange={(e) =>
                        updateSlider(item.key, Number(e.target.value))
                      }
                      className="h-2 w-full cursor-pointer accent-white"
                    />
                  </div>
                ))}
              </section>

              {/* Honest device-capability disclosure for native-only HDR controls */}
              <section className="space-y-2.5 border-t border-white/10 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Hardware Display
                </h3>
                <div className="rounded-xl border border-white/8 bg-[#111111]/40 px-4 py-3 opacity-75">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">
                      HDR peak detection
                    </p>
                    <span className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                      Unavailable
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-gray-400">
                    Not supported on this device or browser playback engine.
                  </p>
                </div>

                <div className="rounded-xl border border-white/8 bg-[#111111]/40 px-4 py-3 opacity-75">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">
                      Hardware tone mapping
                    </p>
                    <span className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                      Unavailable
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-gray-400">
                    Not supported on this device. Picture adjustments above apply live CSS filters instead.
                  </p>
                </div>
              </section>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
