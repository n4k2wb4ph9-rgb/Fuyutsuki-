import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Star, X } from 'lucide-react';
import {
  MAX_REVIEW_LENGTH,
  validateReviewDraft,
  type StarRating,
} from '../utils/reviewsStorage';

export interface WriteReviewModalProps {
  open: boolean;
  animeTitle: string;
  initialRating: StarRating | null;
  onClose: () => void;
  onSubmit: (payload: { rating: StarRating; text: string }) => void;
}

const PICKER_STARS: readonly StarRating[] = [1, 2, 3, 4, 5];

export function WriteReviewModal({
  open,
  animeTitle,
  initialRating,
  onClose,
  onSubmit,
}: WriteReviewModalProps) {
  const [selectedRating, setSelectedRating] = useState<StarRating | null>(
    initialRating
  );
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedRating(initialRating);
    setHoveredRating(null);
    setText('');
    setError(null);
  }, [open, initialRating]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeStarValue = hoveredRating ?? selectedRating ?? 0;
  const isReadyToPost = Boolean(selectedRating && text.trim().length > 0);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateReviewDraft(selectedRating, text);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    onSubmit({ rating: validation.rating, text: validation.text });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-review-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-[28px] border-t border-white/[0.08] bg-[#1c1c1e] px-5 pt-3 pb-7 text-left shadow-2xl sm:rounded-[28px] sm:border sm:p-6"
          >
            {/* Top drag handle */}
            <div className="mx-auto mb-3 h-1 w-11 rounded-full bg-white/15 sm:hidden" />

            {/* Top-right close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close review modal"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <X className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
            </button>

            <div className="pr-11">
              <h3
                id="write-review-title"
                className="text-[22px] leading-tight font-extrabold tracking-tight text-white sm:text-2xl"
              >
                Review {animeTitle}
              </h3>
              <p className="mt-1.5 text-[15px] font-medium text-white/55">
                No spoilers, please &mdash; it&rsquo;s public.
              </p>
            </div>

            {/* Interactive star picker row */}
            <div
              className="mt-6 flex items-center gap-3"
              onMouseLeave={() => setHoveredRating(null)}
            >
              <div className="flex items-center gap-2">
                {PICKER_STARS.map((star) => {
                  const filled = star <= activeStarValue;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        setSelectedRating(star);
                        setError(null);
                      }}
                      onMouseEnter={() => setHoveredRating(star)}
                      aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                      aria-pressed={selectedRating === star}
                      className="rounded-lg p-0.5 transition-transform hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-white/70"
                    >
                      <Star
                        className={`h-8 w-8 transition-colors ${
                          filled
                            ? 'fill-white text-white'
                            : 'fill-transparent text-white/90'
                        }`}
                        strokeWidth={1.65}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <span className="text-[15px] font-medium text-white/60 tabular-nums">
                {activeStarValue > 0 ? `${activeStarValue} / 5` : 'Tap a star'}
              </span>
            </div>

            {/* Review textarea */}
            <div className="mt-5">
              <label htmlFor="review-textarea" className="sr-only">
                Review text
              </label>
              <textarea
                id="review-textarea"
                rows={6}
                value={text}
                maxLength={MAX_REVIEW_LENGTH}
                onChange={(e) => {
                  setText(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="What did you think? Avoid spoilers for people who haven't watched it yet."
                className="min-h-[168px] w-full resize-none rounded-2xl border border-white/[0.12] bg-transparent p-4 text-[15px] leading-relaxed text-white placeholder-white/55 outline-none transition-colors focus:border-white/30"
              />
              <div className="mt-2 flex items-center justify-between gap-3 text-xs font-medium">
                <span className="text-rose-400">{error || ''}</span>
                <span className="shrink-0 text-white/55 tabular-nums">
                  {text.length.toLocaleString()}/{MAX_REVIEW_LENGTH.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Left-aligned Post & Cancel buttons */}
            <div className="mt-4 flex items-center justify-start gap-2.5">
              <button
                type="submit"
                className={`rounded-xl px-5 py-2.5 text-[15px] font-bold transition-all active:scale-[0.97] ${
                  isReadyToPost
                    ? 'bg-white text-black hover:bg-white/90'
                    : 'bg-white/70 text-[#111] hover:bg-white/80'
                }`}
              >
                Post
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/[0.08] px-5 py-2.5 text-[15px] font-bold text-white transition-colors hover:bg-white/[0.14]"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
