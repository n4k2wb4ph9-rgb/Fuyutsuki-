import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRight, Pencil, Star } from 'lucide-react';
import {
  STAR_ROWS,
  applyUserRating,
  computeRatingSummary,
  formatRelativeTime,
  loadAnimeReviewsData,
  loadUserAnimeRating,
  prependReview,
  saveAnimeReviewsData,
  saveUserAnimeRating,
  type AnimeReviewsData,
  type StarRating,
} from '../utils/reviewsStorage';
import { WriteReviewModal } from './WriteReviewModal';

export interface RatingsReviewsProps {
  animeId: string;
  animeTitle: string;
  username?: string;
  isAuthenticated: boolean;
  onNotify?: (message: string) => void;
}

const RATING_STARS: readonly StarRating[] = [1, 2, 3, 4, 5];

export function RatingsReviews({
  animeId,
  animeTitle,
  username,
  isAuthenticated,
  onNotify,
}: RatingsReviewsProps) {
  const shouldReduceMotion = useReducedMotion();
  const [reviewsData, setReviewsData] = useState<AnimeReviewsData>(() =>
    loadAnimeReviewsData(animeId)
  );
  const [userRating, setUserRating] = useState<StarRating | null>(() =>
    loadUserAnimeRating(animeId)
  );
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Reload persisted data whenever the active anime/season ID changes.
  useEffect(() => {
    setReviewsData(loadAnimeReviewsData(animeId));
    setUserRating(loadUserAnimeRating(animeId));
    setHoveredStar(null);
    setModalOpen(false);
  }, [animeId]);

  // When the user logs out, keep reviews intact but clear their own rating highlight.
  useEffect(() => {
    if (!isAuthenticated) {
      setUserRating(loadUserAnimeRating(animeId));
    }
  }, [isAuthenticated, animeId]);

  const summary = useMemo(() => computeRatingSummary(reviewsData), [reviewsData]);
  const displayScore =
    summary.totalCount > 0 ? summary.average.toFixed(1) : '0.0';
  const ratingsCountLabel = `${summary.totalCount} ${
    summary.totalCount === 1 ? 'Rating' : 'Ratings'
  }`;

  const handleRate = (star: StarRating) => {
    const nextData = applyUserRating(reviewsData, star, userRating);
    setReviewsData(nextData);
    setUserRating(star);
    saveAnimeReviewsData(animeId, nextData);
    saveUserAnimeRating(animeId, star);
    onNotify?.(`Rated ${star} ${star === 1 ? 'star' : 'stars'}`);
  };

  const handleSubmitReview = (payload: { rating: StarRating; text: string }) => {
    const authorName = username?.trim() || 'You';
    const { nextData } = prependReview(
      reviewsData,
      {
        username: authorName,
        rating: payload.rating,
        text: payload.text,
      },
      userRating
    );
    setReviewsData(nextData);
    setUserRating(payload.rating);
    saveAnimeReviewsData(animeId, nextData);
    saveUserAnimeRating(animeId, payload.rating);
    onNotify?.('Review posted');
  };

  const activeRateValue = hoveredStar ?? userRating ?? 0;

  return (
    <>
      <section aria-labelledby="heading-ratings-reviews" className="mt-8 text-left">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2
            id="heading-ratings-reviews"
            className="flex items-center gap-1 text-xl font-bold tracking-tight text-white"
          >
            <span>Ratings &amp; reviews</span>
            <ChevronRight className="h-5 w-5 text-gray-400" aria-hidden="true" />
          </h2>
        </div>

        {/* 2-Column Summary Block */}
        <div className="grid grid-cols-[auto_1fr] items-center gap-6 sm:gap-10">
          <div className="min-w-[84px] text-center">
            <div className="text-5xl leading-none font-black tracking-tight text-white tabular-nums">
              {displayScore}
            </div>
            <p className="mt-1.5 text-sm font-medium text-gray-400">out of 5</p>
          </div>

          <div className="min-w-0">
            <div className="space-y-1.5">
              {STAR_ROWS.map((rowStars) => {
                const percent = summary.percentages[rowStars];
                return (
                  <div
                    key={rowStars}
                    className="grid grid-cols-[54px_1fr] items-center gap-2.5"
                  >
                    <div
                      className="flex items-center justify-end gap-[2px]"
                      aria-hidden="true"
                    >
                      {Array.from({ length: rowStars }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="h-2 w-2 fill-gray-400 text-gray-400"
                        />
                      ))}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={false}
                        animate={{ width: `${percent}%` }}
                        transition={{
                          duration: shouldReduceMotion ? 0.01 : 0.35,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="h-full rounded-full bg-white"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2.5 text-right text-xs font-medium text-gray-400 tabular-nums">
              {ratingsCountLabel}
            </p>
          </div>
        </div>

        <div className="mt-5 border-t border-white/10 pt-4">
          {/* Tap to Rate Row */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-medium text-gray-300">
              Tap to Rate
            </span>
            <div
              className="flex items-center gap-1.5 sm:gap-2"
              onMouseLeave={() => setHoveredStar(null)}
            >
              {RATING_STARS.map((star) => {
                const filled = star <= activeRateValue;
                return (
                  <motion.button
                    key={star}
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    onMouseEnter={() => setHoveredStar(star)}
                    onClick={() => handleRate(star)}
                    aria-label={`Rate ${star} out of 5 stars`}
                    aria-pressed={userRating === star}
                    className="rounded-lg p-1 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-white/70"
                  >
                    <Star
                      className={`h-6 w-6 transition-colors ${
                        filled
                          ? 'fill-white text-white'
                          : 'fill-transparent text-white/45'
                      }`}
                      strokeWidth={1.65}
                      aria-hidden="true"
                    />
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Write a review button */}
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg py-1 text-sm font-semibold text-white transition-colors hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
          >
            <Pencil className="h-4 w-4 text-white" aria-hidden="true" />
            <span>Write a review</span>
          </button>
        </div>

        {/* Review Cards Row or Empty State */}
        <div className="scrollbar-hidden -mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8">
          {reviewsData.reviews.length === 0 ? (
            <div className="w-full min-w-[280px] rounded-2xl bg-white/[0.06] px-5 py-7 text-center sm:max-w-md">
              <p className="text-sm font-medium text-gray-400">
                No reviews yet. Be the first to review.
              </p>
            </div>
          ) : (
            reviewsData.reviews.map((review, index) => (
              <motion.article
                key={review.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: shouldReduceMotion ? 0 : Math.min(index * 0.04, 0.24),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex min-w-[300px] max-w-[320px] shrink-0 snap-start flex-col rounded-2xl bg-white/[0.06] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="truncate text-sm font-bold text-white">
                    {review.username}
                  </h3>
                  <time
                    dateTime={new Date(review.createdAt).toISOString()}
                    className="shrink-0 text-xs text-gray-400 tabular-nums"
                  >
                    {formatRelativeTime(review.createdAt)}
                  </time>
                </div>

                <div
                  className="mt-1.5 flex items-center gap-0.5"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {RATING_STARS.map((star) => (
                    <Star
                      key={star}
                      className={`h-3.5 w-3.5 ${
                        star <= review.rating
                          ? 'fill-white text-white'
                          : 'fill-transparent text-white/25'
                      }`}
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  ))}
                </div>

                <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-gray-400">
                  {review.text}
                </p>
              </motion.article>
            ))
          )}
        </div>
      </section>

      <WriteReviewModal
        open={modalOpen}
        animeTitle={animeTitle}
        initialRating={userRating}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmitReview}
      />
    </>
  );
}
