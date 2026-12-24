import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRight, Pencil, Star } from 'lucide-react';
import {
  RATING_VALUES,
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
  routeAnimeId?: string;
  animeTitle: string;
  username?: string;
  isAuthenticated: boolean;
  onNotify?: (message: string) => void;
}

const BUCKET_ROWS: ReadonlyArray<{ label: string; scores: readonly StarRating[] }> = [
  { label: '9–10', scores: [9, 10] },
  { label: '7–8', scores: [7, 8] },
  { label: '5–6', scores: [5, 6] },
  { label: '3–4', scores: [3, 4] },
  { label: '1–2', scores: [1, 2] },
];

export function RatingsReviews({
  animeId,
  routeAnimeId,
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
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setReviewsData(loadAnimeReviewsData(animeId));
    setUserRating(loadUserAnimeRating(animeId));
    setModalOpen(false);
  }, [animeId]);

  useEffect(() => {
    const syncRating = () => {
      setReviewsData(loadAnimeReviewsData(animeId));
      setUserRating(loadUserAnimeRating(animeId));
    };
    window.addEventListener('fuyutsuki:rating-updated', syncRating);
    return () => window.removeEventListener('fuyutsuki:rating-updated', syncRating);
  }, [animeId]);

  useEffect(() => {
    if (!isAuthenticated) {
      setUserRating(loadUserAnimeRating(animeId));
    }
  }, [isAuthenticated, animeId]);

  const summary = useMemo(() => computeRatingSummary(reviewsData), [reviewsData]);
  const hasRatings = summary.totalCount > 0 || reviewsData.reviews.length > 0;
  const displayScore = summary.totalCount > 0 ? summary.average.toFixed(1) : '0.0';
  const ratingsCountLabel = `${summary.totalCount} ${
    summary.totalCount === 1 ? 'Rating' : 'Ratings'
  }`;

  const handleRate = (score: StarRating) => {
    const nextData = applyUserRating(reviewsData, score, userRating);
    setReviewsData(nextData);
    setUserRating(score);
    saveAnimeReviewsData(animeId, nextData);
    saveUserAnimeRating(animeId, score);
    window.dispatchEvent(new CustomEvent('fuyutsuki:rating-updated', { detail: { animeId, rating: score } }));
    onNotify?.(`Rated ${score}/10`);
  };

  const handleSubmitReview = (payload: { rating: StarRating; text: string }) => {
    const authorName = username?.trim() || 'Your review';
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
    window.dispatchEvent(new CustomEvent('fuyutsuki:rating-updated', { detail: { animeId, rating: payload.rating } }));
    onNotify?.('Review posted');
  };

  const targetRouteId = routeAnimeId || animeId;

  const renderScorePicker = () => (
    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
      {RATING_VALUES.map((score) => {
        const selected = userRating === score;
        return (
          <motion.button
            key={score}
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={() => handleRate(score)}
            aria-label={`Rate ${score} out of 10`}
            aria-pressed={selected}
            className={`flex h-9 w-full min-w-[32px] items-center justify-center rounded-full border text-xs font-bold tabular-nums transition-colors ${
              selected
                ? 'border-white bg-white text-black'
                : 'border-white/15 bg-[#111111] text-white/80 hover:border-white/40 hover:text-white'
            }`}
          >
            {score}
          </motion.button>
        );
      })}
    </div>
  );

  return (
    <>
      <section aria-labelledby="heading-ratings-reviews" className="mt-8 text-left">
        {/* Header Row + Divider */}
        <div className="border-b border-white/10 pb-3">
          <Link
            to={`/anime/${targetRouteId}/reviews`}
            state={{ reviewKey: animeId, title: animeTitle }}
            className="group inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-white"
          >
            <h2
              id="heading-ratings-reviews"
              className="text-xl font-bold tracking-tight text-white group-hover:underline"
            >
              Ratings &amp; reviews
            </h2>
            <ChevronRight
              className="h-5 w-5 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white"
              aria-hidden="true"
            />
          </Link>
        </div>

        {!hasRatings ? (
          <div className="py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  Be the first to rate
                </p>
                <p className="mt-0.5 truncate text-xs text-gray-400">
                  {animeTitle}
                </p>
              </div>
              <div className="w-full sm:w-auto sm:min-w-[340px]">
                {renderScorePicker()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#111111] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Write a review</span>
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-6 sm:gap-10">
              <div className="min-w-[84px] text-center">
                <div className="text-5xl leading-none font-black tracking-tight text-white tabular-nums">
                  {displayScore}
                </div>
                <p className="mt-1.5 text-sm font-medium text-gray-400">
                  out of 10
                </p>
              </div>

              <div className="min-w-0">
                <div className="space-y-1.5">
                  {BUCKET_ROWS.map((row) => {
                    const count = row.scores.reduce(
                      (acc, s) => acc + summary.distribution[s],
                      0
                    );
                    const percent =
                      summary.totalCount > 0
                        ? Math.round((count / summary.totalCount) * 100)
                        : 0;
                    return (
                      <div
                        key={row.label}
                        className="grid grid-cols-[44px_1fr] items-center gap-2.5"
                      >
                        <span className="text-right text-[11px] font-medium text-gray-400 tabular-nums">
                          {row.label}
                        </span>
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
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[15px] font-medium text-gray-300">
                  Tap to Rate {userRating ? `(${userRating}/10)` : ''}
                </span>
                <div className="w-full sm:w-auto sm:min-w-[340px]">
                  {renderScorePicker()}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#111111] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Write a review</span>
              </button>
            </div>

            {reviewsData.reviews.length > 0 && (
              <div className="scrollbar-hidden -mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:scroll-px-8 sm:px-8">
                {reviewsData.reviews.map((review, index) => (
                  <motion.article
                    key={review.id}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: shouldReduceMotion ? 0 : Math.min(index * 0.04, 0.24),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="flex min-w-[290px] max-w-[320px] shrink-0 snap-start flex-col rounded-xl border border-white/10 bg-[#0A0A0A] p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="truncate text-sm font-bold text-white">
                        {review.username === 'You' ? 'Your review' : review.username}
                      </h3>
                      <time
                        dateTime={new Date(review.createdAt).toISOString()}
                        className="shrink-0 text-xs text-gray-400 tabular-nums"
                      >
                        {formatRelativeTime(review.createdAt).toLowerCase()}
                      </time>
                    </div>

                    <div
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-white tabular-nums"
                      aria-label={`${review.rating} out of 10`}
                    >
                      <Star className="h-3.5 w-3.5 fill-white text-white" aria-hidden="true" />
                      <span>{review.rating}</span>
                      <span className="font-normal text-gray-400">/ 10</span>
                    </div>

                    <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-white/80">
                      {review.text}
                    </p>
                  </motion.article>
                ))}
              </div>
            )}
          </>
        )}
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
