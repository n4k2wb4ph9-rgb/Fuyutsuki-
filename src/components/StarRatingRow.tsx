import { useState } from 'react';
import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import type { StarRating } from '../utils/reviewsStorage';

interface StarRatingRowProps {
  /** Current rating on the canonical 1–10 scale, or null when unrated. */
  value: StarRating | null;
  /** Called with the canonical 1–10 rating (star index * 2). */
  onRate: (rating: StarRating) => void;
  /** Size variant for compact or standard spacing. */
  size?: 'sm' | 'md';
  /** Accessible group label. */
  ariaLabel?: string;
}

const STARS = [1, 2, 3, 4, 5] as const;

export function StarRatingRow({
  value,
  onRate,
  size = 'md',
  ariaLabel = 'Rate out of 5 stars',
}: StarRatingRowProps) {
  const [hoverStar, setHoverStar] = useState<number | null>(null);
  const effectiveStars = hoverStar !== null ? hoverStar : value ? value / 2 : 0;

  const iconClass = size === 'sm' ? 'h-5 w-5' : 'h-[22px] w-[22px] sm:h-6 sm:w-6';
  const btnClass = size === 'sm' ? 'h-9 w-8' : 'h-10 w-8 sm:w-9';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      onMouseLeave={() => setHoverStar(null)}
      className="flex shrink-0 items-center gap-0.5 sm:gap-1"
    >
      {STARS.map((star) => {
        const canonicalScore = (star * 2) as StarRating;
        const fillAmount = Math.max(0, Math.min(1, effectiveStars - (star - 1)));
        const isFull = fillAmount >= 1;
        const isHalf = fillAmount >= 0.5 && fillAmount < 1;
        const isSelected = value !== null && Math.ceil(value / 2) === star;

        return (
          <motion.button
            key={star}
            type="button"
            whileTap={{ scale: 0.86 }}
            onMouseEnter={() => setHoverStar(star)}
            onFocus={() => setHoverStar(star)}
            onBlur={() => setHoverStar(null)}
            onClick={() => onRate(canonicalScore)}
            aria-label={`Rate ${star} out of 5 stars`}
            aria-pressed={isSelected}
            className={`relative flex shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${btnClass}`}
          >
            {/* Outline base star */}
            <Star
              className={`${iconClass} transition-colors ${
                isFull || isHalf
                  ? 'text-white'
                  : 'text-white/55 hover:text-white/85'
              }`}
              strokeWidth={1.55}
              aria-hidden="true"
            />
            {/* Full or half white fill overlay */}
            {(isFull || isHalf) && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                style={
                  isHalf
                    ? { clipPath: 'inset(0 50% 0 0)' }
                    : undefined
                }
              >
                <Star
                  className={`${iconClass} fill-white text-white`}
                  strokeWidth={1.55}
                />
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
