import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Pencil, Star } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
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
import { WriteReviewModal } from '../components/WriteReviewModal';

type ReviewSortMode = 'newest' | 'highest' | 'lowest';

const RATING_STARS: readonly StarRating[] = [1, 2, 3, 4, 5];

interface ReviewsLocationState {
  reviewKey?: string;
  title?: string;
}

export function ReviewsPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { getAnimeById, isAuthenticated, currentUser, userProfile, showToast } =
    useAppState();

  const routeState = (location.state as ReviewsLocationState | null) ?? null;
  const cachedAnime = getAnimeById(id);
  const reviewKey = routeState?.reviewKey || id || 'unknown';
  const animeTitle =
    routeState?.title ||
    (cachedAnime.title !== 'Unknown Anime' ? cachedAnime.title : 'Anime');
  const currentUsername = isAuthenticated
    ? currentUser?.name || userProfile.name || currentUser?.email?.split('@')[0]
    : undefined;

  const [reviewsData, setReviewsData] = useState<AnimeReviewsData>(() =>
    loadAnimeReviewsData(reviewKey)
  );
  const [userRating, setUserRating] = useState<StarRating | null>(() =>
    loadUserAnimeRating(reviewKey)
  );
  const [sortMode, setSortMode] = useState<ReviewSortMode>('newest');
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setReviewsData(loadAnimeReviewsData(reviewKey));
    setUserRating(loadUserAnimeRating(reviewKey));
  }, [reviewKey]);

  const summary = useMemo(() => computeRatingSummary(reviewsData), [reviewsData]);

  const sortedReviews = useMemo(() => {
    const list = [...reviewsData.reviews];
    if (sortMode === 'highest') {
      list.sort((a, b) => b.rating - a.rating || b.createdAt - a.createdAt);
    } else if (sortMode === 'lowest') {
      list.sort((a, b) => a.rating - b.rating || b.createdAt - a.createdAt);
    } else {
      list.sort((a, b) => b.createdAt - a.createdAt);
    }
    return list;
  }, [reviewsData.reviews, sortMode]);

  const handleRate = (star: StarRating) => {
    const nextData = applyUserRating(reviewsData, star, userRating);
    setReviewsData(nextData);
    setUserRating(star);
    saveAnimeReviewsData(reviewKey, nextData);
    saveUserAnimeRating(reviewKey, star);
    showToast(`Rated ${star} ${star === 1 ? 'star' : 'stars'}`);
  };

  const handleSubmitReview = (payload: { rating: StarRating; text: string }) => {
    const { nextData } = prependReview(
      reviewsData,
      {
        username: currentUsername?.trim() || 'Your review',
        rating: payload.rating,
        text: payload.text,
      },
      userRating
    );
    setReviewsData(nextData);
    setUserRating(payload.rating);
    saveAnimeReviewsData(reviewKey, nextData);
    saveUserAnimeRating(reviewKey, payload.rating);
    showToast('Review posted');
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (id) {
      navigate(`/anime/${id}`);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-black pb-20 text-white">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-black/95 px-4 backdrop-blur-md sm:px-8">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/10"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <h1 className="truncate px-3 text-center text-base font-bold tracking-tight text-white">
          Ratings &amp; reviews
        </h1>

        <div className="h-10 w-10 shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4 sm:px-8">
        {/* Compact Summary + Tap to Rate */}
        <section className="rounded-xl border border-white/10 bg-[#0A0A0A] p-4">
          <div className="grid grid-cols-[auto_1fr] items-center gap-6">
            <div className="min-w-[76px] text-center">
              <div className="text-4xl leading-none font-black tracking-tight text-white tabular-nums">
                {summary.totalCount > 0 ? summary.average.toFixed(1) : '0.0'}
              </div>
              <p className="mt-1 text-xs text-gray-400">out of 5</p>
            </div>
            <div className="space-y-1">
              {STAR_ROWS.map((rowStars) => (
                <div key={rowStars} className="grid grid-cols-[44px_1fr] items-center gap-2">
                  <div className="flex items-center justify-end gap-[1px]">
                    {Array.from({ length: rowStars }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="h-2 w-2 fill-gray-400 text-gray-400"
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-white transition-all duration-300"
                      style={{ width: `${summary.percentages[rowStars]}%` }}
                    />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-right text-xs text-gray-400 tabular-nums">
                {summary.totalCount} {summary.totalCount === 1 ? 'Rating' : 'Ratings'}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
            <div className="flex items-center gap-1">
              {RATING_STARS.map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleRate(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className="rounded-lg p-1 transition-colors hover:bg-white/10"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= (userRating ?? 0)
                        ? 'fill-white text-white'
                        : 'fill-transparent text-white/45'
                    }`}
                    strokeWidth={1.6}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#111111] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white hover:text-black"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Write a review</span>
            </button>
          </div>
        </section>

        {/* Crisp Sort Tabs */}
        <div
          role="tablist"
          aria-label="Sort reviews"
          className="mt-5 flex items-center gap-2"
        >
          {(
            [
              { id: 'newest', label: 'Newest' },
              { id: 'highest', label: 'Highest' },
              { id: 'lowest', label: 'Lowest' },
            ] as const
          ).map((tab) => {
            const active = sortMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSortMode(tab.id)}
                className={`rounded-lg border px-4 py-2 text-xs font-bold tracking-wide transition-colors ${
                  active
                    ? 'border-white bg-white text-black'
                    : 'border-white/12 bg-[#111111] text-white/80 hover:border-white/30 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Vertical Review Cards */}
        <div className="mt-4 space-y-3">
          {sortedReviews.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0A0A0A] px-5 py-12 text-center">
              <p className="text-sm font-semibold text-white">No reviews yet.</p>
              <p className="mt-1 text-xs text-gray-400">
                Be the first to review {animeTitle}.
              </p>
            </div>
          ) : (
            sortedReviews.map((review) => {
              const isOwn =
                review.username === 'You' ||
                review.username === 'Your review' ||
                (Boolean(currentUsername) && review.username === currentUsername);
              const relative = formatRelativeTime(review.createdAt).toLowerCase();

              return (
                <article
                  key={review.id}
                  className="rounded-xl border border-white/10 bg-[#0A0A0A] p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="truncate text-sm font-bold text-white">
                      {isOwn ? 'Your review' : review.username}
                    </h2>
                    <time
                      dateTime={new Date(review.createdAt).toISOString()}
                      className="shrink-0 text-xs text-gray-400 tabular-nums"
                    >
                      {relative}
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

                  <p className="mt-2.5 text-sm leading-relaxed text-white/85 whitespace-pre-wrap">
                    {review.text}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </main>

      <WriteReviewModal
        open={modalOpen}
        animeTitle={animeTitle}
        initialRating={userRating}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmitReview}
      />
    </div>
  );
}
