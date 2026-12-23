import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import {
  DEFAULT_VIDEO_TUNING,
  TONE_MAPPING_OPTIONS,
  VIDEO_OUTPUT_PRESETS,
  type ToneMappingMode,
  type VideoOutputPreset,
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
  const [toneMenuOpen, setToneMenuOpen] = useState(true);

  const selectedToneLabel =
    TONE_MAPPING_OPTIONS.find((opt) => opt.id === tuning.toneMapping)?.label ??
    'Auto';

  const handleSelectPreset = (preset: VideoOutputPreset) => {
    onChangeTuning({
      ...tuning,
      outputPreset: preset,
    });
  };

  const handleToggleHdrPeak = () => {
    onChangeTuning({
      ...tuning,
      hdrPeakDetection: !tuning.hdrPeakDetection,
    });
  };

  const handleSelectToneMapping = (mode: ToneMappingMode) => {
    onChangeTuning({
      ...tuning,
      toneMapping: mode,
    });
  };

  const handleReset = () => {
    onChangeTuning({ ...DEFAULT_VIDEO_TUNING });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="player-video-tuning-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Video tuning"
          className="pointer-events-auto absolute inset-0 z-[60] flex justify-end bg-black/60 backdrop-blur-sm"
        >
          <motion.aside
            key="player-video-tuning-sheet"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[60%] max-w-[520px] flex-col border-l border-white/10 bg-[#0A0A0A] p-5 text-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between gap-3">
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Video
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-lg border border-white/12 bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white/90 transition-colors hover:border-white/30 hover:text-white active:scale-95"
                >
                  Reset tuning
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-white/12 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 active:scale-95"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Scrollable body */}
            <div className="mt-5 min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">
              {/* Output preset */}
              <section>
                <h3 className="mb-2.5 text-sm font-semibold text-gray-400">
                  Output preset
                </h3>
                <div className="space-y-2">
                  {VIDEO_OUTPUT_PRESETS.map((preset) => {
                    const selected = tuning.outputPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                          selected
                            ? 'border-white/15 bg-white/10 text-white'
                            : 'border-white/8 bg-[#111111]/60 text-white/90 hover:border-white/15 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white">
                            {preset.label}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-400">
                            {preset.description}
                          </p>
                        </div>
                        {selected && (
                          <Check
                            className="h-5 w-5 shrink-0 text-white"
                            strokeWidth={2.5}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* HDR peak detection toggle */}
              <section className="rounded-xl border border-white/10 bg-[#111111]/60 px-4 py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">
                      HDR peak detection
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Estimate HDR peak brightness when metadata is bad or missing.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tuning.hdrPeakDetection}
                    aria-label="HDR peak detection"
                    onClick={handleToggleHdrPeak}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      tuning.hdrPeakDetection
                        ? 'border-white bg-white'
                        : 'border-white/15 bg-[#0A0A0A]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full transition-transform ${
                        tuning.hdrPeakDetection
                          ? 'translate-x-6 bg-black'
                          : 'translate-x-1 bg-white'
                      }`}
                    />
                  </button>
                </div>
              </section>

              {/* Tone mapping */}
              <section>
                <button
                  type="button"
                  onClick={() => setToneMenuOpen((o) => !o)}
                  aria-expanded={toneMenuOpen}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#111111] px-4 py-3 text-left transition-colors hover:border-white/20"
                >
                  <div>
                    <p className="text-sm font-bold text-white">Tone mapping</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {selectedToneLabel} · Applied
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-gray-400 transition-transform ${
                      toneMenuOpen ? 'rotate-180' : ''
                    }`}
                    strokeWidth={2}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {toneMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2 space-y-1 rounded-xl border border-white/10 bg-[#0A0A0A] p-1.5">
                        {TONE_MAPPING_OPTIONS.map((option) => {
                          const selected = tuning.toneMapping === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => handleSelectToneMapping(option.id)}
                              className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                                selected
                                  ? 'bg-white/12 font-semibold text-white'
                                  : 'text-white/80 hover:bg-white/[0.06] hover:text-white'
                              }`}
                            >
                              <span>{option.label}</span>
                              {selected && (
                                <Check
                                  className="h-4 w-4 shrink-0 text-white"
                                  strokeWidth={2.5}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
