export type StarRating = 1 | 2 | 3 | 4 | 5;

export interface AnimeReview {
  id: string;
  username: string;
  rating: StarRating;
  text: string;
  createdAt: number;
}

export type RatingDistribution = Record<StarRating, number>;

export interface AnimeReviewsData {
  ratingCounts: RatingDistribution;
  reviews: AnimeReview[];
}

export interface RatingSummary {
  average: number;
  totalCount: number;
  distribution: RatingDistribution;
  percentages: Record<StarRating, number>;
}

export interface ReviewStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  length?: number;
  key?(index: number): string | null;
}

export const STAR_ROWS: readonly StarRating[] = [5, 4, 3, 2, 1];
export const REVIEWS_STORAGE_PREFIX = 'reviews_';
export const USER_RATING_STORAGE_PREFIX = 'user_rating_';
export const MAX_REVIEW_LENGTH = 5000;

export function getReviewsStorageKey(animeId: string): string {
  return `${REVIEWS_STORAGE_PREFIX}${animeId}`;
}

export function getUserRatingStorageKey(animeId: string): string {
  return `${USER_RATING_STORAGE_PREFIX}${animeId}`;
}

export function createEmptyRatingCounts(): RatingDistribution {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

export function createEmptyReviewsData(): AnimeReviewsData {
  return {
    ratingCounts: createEmptyRatingCounts(),
    reviews: [],
  };
}

export function isValidStarRating(value: unknown): value is StarRating {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function sanitizeReview(raw: unknown): AnimeReview | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (!isValidStarRating(candidate.rating)) return null;
  const text = typeof candidate.text === 'string' ? candidate.text.trim() : '';
  if (!text) return null;
  const username =
    typeof candidate.username === 'string' && candidate.username.trim()
      ? candidate.username.trim()
      : 'You';
  const createdAt =
    typeof candidate.createdAt === 'number' && Number.isFinite(candidate.createdAt)
      ? candidate.createdAt
      : Date.now();
  const id =
    typeof candidate.id === 'string' && candidate.id.trim()
      ? candidate.id.trim()
      : `rev-${createdAt}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    username,
    rating: candidate.rating,
    text,
    createdAt,
  };
}

export function parseReviewsData(raw: string | null): AnimeReviewsData {
  if (!raw) return createEmptyReviewsData();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const reviews = parsed
        .map(sanitizeReview)
        .filter((item): item is AnimeReview => item !== null);
      const ratingCounts = createEmptyRatingCounts();
      for (const review of reviews) {
        ratingCounts[review.rating] += 1;
      }
      return { ratingCounts, reviews };
    }
    if (!parsed || typeof parsed !== 'object') {
      return createEmptyReviewsData();
    }
    const obj = parsed as Record<string, unknown>;
    const reviews = Array.isArray(obj.reviews)
      ? obj.reviews
          .map(sanitizeReview)
          .filter((item): item is AnimeReview => item !== null)
      : [];
    const rawCounts = obj.ratingCounts as Record<string, unknown> | undefined;
    const ratingCounts = createEmptyRatingCounts();
    if (rawCounts && typeof rawCounts === 'object') {
      for (const star of STAR_ROWS) {
        ratingCounts[star] = sanitizeCount(rawCounts[star] ?? rawCounts[String(star)]);
      }
    } else {
      for (const review of reviews) {
        ratingCounts[review.rating] += 1;
      }
    }
    return { ratingCounts, reviews };
  } catch {
    return createEmptyReviewsData();
  }
}

export function computeRatingSummary(data: AnimeReviewsData): RatingSummary {
  const distribution: RatingDistribution = {
    1: sanitizeCount(data.ratingCounts[1]),
    2: sanitizeCount(data.ratingCounts[2]),
    3: sanitizeCount(data.ratingCounts[3]),
    4: sanitizeCount(data.ratingCounts[4]),
    5: sanitizeCount(data.ratingCounts[5]),
  };
  let totalCount = 0;
  let weightedSum = 0;
  for (const star of STAR_ROWS) {
    const count = distribution[star];
    totalCount += count;
    weightedSum += count * star;
  }

  const average =
    totalCount > 0 ? Math.round((weightedSum / totalCount) * 10) / 10 : 0;

  const percentages: Record<StarRating, number> = {
    1: totalCount > 0 ? Math.round((distribution[1] / totalCount) * 100) : 0,
    2: totalCount > 0 ? Math.round((distribution[2] / totalCount) * 100) : 0,
    3: totalCount > 0 ? Math.round((distribution[3] / totalCount) * 100) : 0,
    4: totalCount > 0 ? Math.round((distribution[4] / totalCount) * 100) : 0,
    5: totalCount > 0 ? Math.round((distribution[5] / totalCount) * 100) : 0,
  };

  return { average, totalCount, distribution, percentages };
}

export function applyUserRating(
  data: AnimeReviewsData,
  nextRating: StarRating,
  previousUserRating: StarRating | null
): AnimeReviewsData {
  const ratingCounts: RatingDistribution = { ...data.ratingCounts };
  if (previousUserRating && ratingCounts[previousUserRating] > 0) {
    ratingCounts[previousUserRating] -= 1;
  }
  ratingCounts[nextRating] += 1;
  return {
    ratingCounts,
    reviews: data.reviews,
  };
}

export function prependReview(
  data: AnimeReviewsData,
  review: Omit<AnimeReview, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
  previousUserRating: StarRating | null = null
): { nextData: AnimeReviewsData; savedReview: AnimeReview } {
  const savedReview: AnimeReview = {
    id:
      review.id ||
      `rev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    username: review.username.trim() || 'You',
    rating: review.rating,
    text: review.text.trim(),
    createdAt: review.createdAt ?? Date.now(),
  };

  const withRating = applyUserRating(data, savedReview.rating, previousUserRating);
  return {
    savedReview,
    nextData: {
      ratingCounts: withRating.ratingCounts,
      reviews: [savedReview, ...withRating.reviews],
    },
  };
}

export function validateReviewDraft(
  rating: number | null,
  text: string
): { ok: true; rating: StarRating; text: string } | { ok: false; error: string } {
  if (!isValidStarRating(rating)) {
    return { ok: false, error: 'Please select a star rating before submitting.' };
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please write a short review before submitting.' };
  }
  if (trimmed.length > MAX_REVIEW_LENGTH) {
    return {
      ok: false,
      error: `Please keep your review under ${MAX_REVIEW_LENGTH.toLocaleString()} characters.`,
    };
  }
  return { ok: true, rating, text: trimmed };
}

export function formatRelativeTime(createdAt: number, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, nowMs - createdAt);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

export function extractYouTubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId: string | null = null;
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.slice('/embed/'.length).split('/')[0] || null;
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.slice('/shorts/'.length).split('/')[0] || null;
      }
    } else if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || null;
    }
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
  } catch {
    return null;
  }
}

function getBrowserStorage(storage?: ReviewStorageLike | null): ReviewStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadAnimeReviewsData(
  animeId: string,
  storage?: ReviewStorageLike | null
): AnimeReviewsData {
  const target = getBrowserStorage(storage);
  if (!target || !animeId) return createEmptyReviewsData();
  try {
    return parseReviewsData(target.getItem(getReviewsStorageKey(animeId)));
  } catch {
    return createEmptyReviewsData();
  }
}

export function saveAnimeReviewsData(
  animeId: string,
  data: AnimeReviewsData,
  storage?: ReviewStorageLike | null
): void {
  const target = getBrowserStorage(storage);
  if (!target || !animeId) return;
  try {
    target.setItem(getReviewsStorageKey(animeId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserAnimeRating(
  animeId: string,
  storage?: ReviewStorageLike | null
): StarRating | null {
  const target = getBrowserStorage(storage);
  if (!target || !animeId) return null;
  try {
    const raw = target.getItem(getUserRatingStorageKey(animeId));
    if (!raw) return null;
    const parsed = Number(raw);
    return isValidStarRating(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveUserAnimeRating(
  animeId: string,
  rating: StarRating | null,
  storage?: ReviewStorageLike | null
): void {
  const target = getBrowserStorage(storage);
  if (!target || !animeId) return;
  try {
    const key = getUserRatingStorageKey(animeId);
    if (rating === null) target.removeItem(key);
    else target.setItem(key, String(rating));
  } catch {
    // Ignore storage quota errors
  }
}

/** Clears personal rating highlights on logout while keeping reviews_${animeId} intact. */
export function clearAllUserRatingHighlights(storage?: ReviewStorageLike | null): void {
  const target = getBrowserStorage(storage);
  if (!target || typeof target.length !== 'number' || typeof target.key !== 'function') {
    return;
  }
  const keysToRemove: string[] = [];
  for (let i = 0; i < target.length; i += 1) {
    const key = target.key(i);
    if (key && key.startsWith(USER_RATING_STORAGE_PREFIX)) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    try {
      target.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}
