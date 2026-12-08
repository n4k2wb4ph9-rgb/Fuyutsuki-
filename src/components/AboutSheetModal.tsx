import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Link2 } from 'lucide-react';
import type {
  CommonSenseCardData,
  TomatometerCardData,
} from '../utils/detailFormatters';

export type AboutSheetKind = 'synopsis' | 'common-sense' | 'tomatometer';

function XSocialIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-3.5 w-3.5 shrink-0 fill-current"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function TomatoScoreIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`${className} shrink-0`} aria-hidden="true">
      <circle cx="10" cy="11.2" r="7.2" fill="#FA320A" />
      <path
        d="M10 3.2c.6 1.3 1.7 1.9 3.2 2.1-1.3.7-2.2 1.2-3.2 2.4-1-1.2-1.9-1.7-3.2-2.4 1.5-.2 2.6-.8 3.2-2.1Z"
        fill="#30D158"
      />
    </svg>
  );
}

export function AgeCheckIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`${className} shrink-0`} aria-hidden="true">
      <circle
        cx="10"
        cy="10"
        r="8.2"
        fill="none"
        stroke="#30D158"
        strokeWidth="1.7"
      />
      <path
        d="M6.4 10.2l2.4 2.4 4.8-5.1"
        fill="none"
        stroke="#30D158"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface AboutSheetModalProps {
  activeSheet: AboutSheetKind | null;
  onClose: () => void;
  title: string;
  genresLabel: string;
  description: string;
  ratingLabel: string;
  commonSense: CommonSenseCardData;
  tomatometer: TomatometerCardData;
  officialUrl?: string;
  twitterUrl?: string;
  twitterHandle?: string;
}

export function AboutSheetModal({
  activeSheet,
  onClose,
  title,
  genresLabel,
  description,
  ratingLabel,
  commonSense,
  tomatometer,
  officialUrl,
  twitterUrl,
  twitterHandle,
}: AboutSheetModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!activeSheet) return;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeSheet, onClose]);

  const sheetHeaderTitle =
    activeSheet === 'common-sense'
      ? 'Common Sense'
      : activeSheet === 'tomatometer'
        ? 'Tomatometer'
        : title;

  return (
    <AnimatePresence>
      {activeSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-sheet-title"
            initial={{ opacity: 0, y: 48 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 48 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-h-[82vh] w-full overflow-y-auto rounded-t-[28px] border-t border-white/12 bg-[#1C1C1E] px-6 pt-5 pb-10 text-left text-white shadow-2xl sm:max-w-lg sm:rounded-[28px] sm:border sm:p-7"
          >
            {/* Header Row: Title + Circular Close (X) Button */}
            <div className="flex items-center justify-between gap-4 pb-5">
              <h2
                id="about-sheet-title"
                className="text-lg font-bold tracking-tight text-white sm:text-xl"
              >
                {sheetHeaderTitle}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close details folder"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/12 text-white transition-colors hover:bg-white/22 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
              >
                <X className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
              </button>
            </div>

            {activeSheet === 'synopsis' && (
              <div>
                <p className="text-[17px] leading-[1.45] font-semibold text-white/95 sm:text-lg">
                  {description}
                </p>

                {genresLabel && (
                  <p className="mt-5 text-xs font-bold tracking-wider text-white/50 uppercase">
                    {genresLabel}
                  </p>
                )}

                {(officialUrl || twitterUrl) && (
                  <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-white/10 pt-4">
                    {officialUrl && (
                      <a
                        href={officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A84FF] hover:underline"
                      >
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                        <span>Official Site</span>
                      </a>
                    )}
                    {twitterUrl && twitterHandle && (
                      <a
                        href={twitterUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A84FF] hover:underline"
                      >
                        <XSocialIcon />
                        <span>{twitterHandle}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeSheet === 'common-sense' && (
              <div>
                <div className="flex items-center gap-2.5">
                  <AgeCheckIcon className="h-6 w-6" />
                  <span className="text-2xl font-extrabold tracking-tight text-white tabular-nums">
                    {commonSense.ageLabel}
                  </span>
                  <span className="rounded-[4px] border border-white/35 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-white/85 uppercase">
                    {ratingLabel}
                  </span>
                </div>

                <p className="mt-4 text-[17px] leading-[1.45] font-semibold text-white/95">
                  {commonSense.fullDetails}
                </p>

                <dl className="mt-6 divide-y divide-white/10 border-t border-white/10">
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-sm font-semibold text-white/60">
                      Age Guidance
                    </dt>
                    <dd className="text-sm font-bold text-white tabular-nums">
                      Ages {commonSense.ageLabel}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-sm font-semibold text-white/60">
                      Content Advisories
                    </dt>
                    <dd className="text-right text-sm font-semibold text-white">
                      {commonSense.advisories.join(', ')}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {activeSheet === 'tomatometer' && (
              <div>
                <div className="flex items-center gap-2.5">
                  <TomatoScoreIcon className="h-6 w-6" />
                  <span className="text-2xl font-extrabold tracking-tight text-white tabular-nums">
                    {tomatometer.scorePercent}%
                  </span>
                </div>
                <p className="mt-1 text-xs font-bold tracking-wider text-white/50 uppercase">
                  Certified Fresh Consensus
                </p>

                <dl className="mt-5 divide-y divide-white/10 border-t border-white/10">
                  <div className="flex items-center justify-between py-3.5">
                    <dt className="text-base font-semibold text-white/70">Reviews</dt>
                    <dd className="text-base font-bold text-white tabular-nums">
                      {tomatometer.reviews}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3.5">
                    <dt className="text-base font-semibold text-white/70">Fresh</dt>
                    <dd className="text-base font-bold text-white tabular-nums">
                      {tomatometer.fresh}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3.5">
                    <dt className="text-base font-semibold text-white/70">Rotten</dt>
                    <dd className="text-base font-bold text-white tabular-nums">
                      {tomatometer.rotten}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3.5">
                    <dt className="text-base font-semibold text-white/70">Average</dt>
                    <dd className="text-base font-bold text-white tabular-nums">
                      {tomatometer.average}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
