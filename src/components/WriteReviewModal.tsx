import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Star, X } from 'lucide-react';
import {
  MAX_REVIEW_LENGTH,
  RATING_VALUES,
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
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedRating(initialRating);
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
            className="relative w-full max-w-md rounded-t-2xl border-t border-white/10 bg-[#0A0A0A] px-5 pt-4 pb-7 text-left shadow-2xl sm:rounded-2xl sm:border sm:p-6"
          >
            {/* Top drag handle */}
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

            {/* Top-right close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close review modal"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white/85 backdrop-blur-md transition-colors hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <X className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
            </button>

            <div className="pr-11">
              <h3
                id="write-review-title"
                className="text-xl leading-tight font-bold tracking-tight text-white sm:text-2xl"
              >
                Review {animeTitle}
              </h3>
              <p className="mt-1.5 text-sm font-medium text-gray-400">
                No spoilers, please &mdash; it&rsquo;s public.
              </p>
            </div>

            {/* Interactive 1-10 rating selector */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-gray-400">
                <span>Your rating</span>
                <span className="inline-flex items-center gap-1 tabular-nums text-white">
                  {selectedRating ? (
                    <>
                      <Star className="h-3.5 w-3.5 fill-white text-white" aria-hidden="true" />
                      <span>{selectedRating} / 10</span>
                    </>
                  ) : (
                    'Select 1–10'
                  )}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-10 sm:gap-1.5">
                {RATING_VALUES.map((score) => {
                  const selected = selectedRating === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      onClick={() => {
                        setSelectedRating(score);
                        setError(null);
                      }}
                      aria-label={`Rate ${score} out of 10`}
                      aria-pressed={selected}
                      className={`flex h-9 w-full items-center justify-center rounded-full border text-sm font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                        selected
                          ? 'border-white bg-white text-black'
                          : 'border-white/15 bg-[#111111] text-white/80 hover:border-white/40 hover:text-white'
                      }`}
                    >
                      {score}
                    </button>
                  );
                })}
              </div>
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
                className="min-h-[168px] w-full resize-none rounded-xl border border-white/12 bg-[#111111] p-4 text-sm leading-relaxed text-white placeholder-gray-500 outline-none transition-colors focus:border-white/40"
              />
              <div className="mt-2 flex items-center justify-between gap-3 text-xs font-medium">
                <span className="text-rose-400">{error || ''}</span>
                <span className="shrink-0 text-gray-400 tabular-nums">
                  {text.length.toLocaleString()}/{MAX_REVIEW_LENGTH.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Left-aligned Post & Cancel buttons */}
            <div className="mt-4 flex items-center justify-start gap-2.5">
              <button
                type="submit"
                className={`rounded-lg border px-5 py-2.5 text-sm font-bold transition-colors ${
                  isReadyToPost
                    ? 'border-white bg-white text-black hover:bg-white/90'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                Post
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/12 bg-[#111111] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:border-white/35"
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
