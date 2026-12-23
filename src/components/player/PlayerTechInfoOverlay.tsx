import { AnimatePresence, motion } from 'framer-motion';
import { Server, X } from 'lucide-react';
import type { TechnicalInfoData } from '../../utils/playerMetadata';

export interface PlayerTechInfoOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  data: TechnicalInfoData;
}

export function PlayerTechInfoOverlay({
  isOpen,
  onClose,
  data,
}: PlayerTechInfoOverlayProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="player-tech-info"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Technical stream info"
          className="pointer-events-auto absolute top-6 left-6 z-[56] w-[min(92vw,440px)] rounded-2xl border border-white/12 bg-black/82 p-5 text-white shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400">
                Source
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/10">
                  <Server className="h-3.5 w-3.5 text-white" strokeWidth={2} />
                </span>
                <span className="truncate text-base font-bold text-white">
                  {data.providerName}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-white/80">
                {data.providerDetail}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close technical info"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/10 text-white/85 transition-colors hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <p className="mt-2.5 border-b border-white/10 pb-3 text-xs leading-relaxed text-gray-400">
            {data.summaryLine}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400">
                Video
              </p>
              <dl className="mt-1.5 space-y-1">
                {data.videoRows.map((row) => (
                  <div key={row.label} className="text-xs leading-snug">
                    <dt className="inline text-gray-400">{row.label}: </dt>
                    <dd className="inline font-bold text-white">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400">
                Audio
              </p>
              <dl className="mt-1.5 space-y-1">
                {data.audioRows.map((row) => (
                  <div key={row.label} className="text-xs leading-snug">
                    <dt className="inline text-gray-400">{row.label}: </dt>
                    <dd className="inline font-bold text-white">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
