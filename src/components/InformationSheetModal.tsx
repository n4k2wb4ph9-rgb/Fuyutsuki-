import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

export interface InformationSheetModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  synopsis: string;
  releaseYear?: string;
  ageRating?: string;
  studio?: string;
  basedOn?: string;
  status?: string;
  episodesCount?: number;
  hasDub?: boolean;
  hasSub?: boolean;
  hasCc?: boolean;
}

export function InformationSheetModal({
  open,
  onClose,
  title,
  synopsis,
  releaseYear,
  ageRating,
  studio,
  basedOn,
  status,
  episodesCount,
  hasDub = true,
  hasSub = true,
  hasCc = true,
}: InformationSheetModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const numericAge = ageRating?.match(/\d+/)?.[0] || ageRating || '13';
  const badges: string[] = [];
  if (releaseYear) badges.push(releaseYear);
  if (numericAge) badges.push(numericAge);
  badges.push('HD');
  if (hasSub) badges.push('SUB');
  if (hasDub) badges.push('DUB');
  if (hasCc) badges.push('CC');

  const rows = [
    { label: 'Studio', value: studio || 'Unknown' },
    { label: 'Based on', value: basedOn || 'Other' },
    { label: 'Released', value: releaseYear || 'TBA' },
    { label: 'Status', value: status || 'Unknown' },
    {
      label: 'Episodes',
      value:
        typeof episodesCount === 'number' && episodesCount > 0
          ? String(episodesCount)
          : 'TBA',
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-sheet-heading"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border-t border-white/10 bg-[#0A0A0A] px-5 pt-4 pb-10 text-left text-white shadow-2xl sm:max-w-lg sm:rounded-2xl sm:border sm:p-6"
          >
            {/* Top drag indicator */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id="info-sheet-heading"
                  className="text-xl font-bold tracking-tight text-white"
                >
                  {title}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-gray-400">Anime</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close information sheet"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-white hover:text-black"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {synopsis && (
              <p className="mt-4 text-sm leading-relaxed text-white/85">
                {synopsis}
              </p>
            )}

            {/* Compact rounded-md metadata badges */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {badges.map((badge) => (
                <span
                  key={badge}
                  className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase tabular-nums"
                >
                  {badge}
                </span>
              ))}
            </div>

            <div className="mt-6 border-t border-white/10 pt-5">
              <h3 className="text-base font-bold tracking-tight text-white">
                Information
              </h3>
              <dl className="mt-3 divide-y divide-white/10 border-b border-white/10">
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-baseline justify-between gap-4 py-3 text-sm"
                  >
                    <dt className="shrink-0 text-gray-400">{row.label}</dt>
                    <dd className="text-right font-semibold text-white tabular-nums">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
