export type StarRating = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type Rating10 = StarRating;

export interface AnimeReview {
  id: string;
  username: string;
  rating: StarRating;
  text: string;
  createdAt: number;
}

export type RatingDistribution = Record<StarRating, number>;

export interface AnimeReviewsData {
  scale?: 10;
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

export const STAR_ROWS: readonly StarRating[] = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const RATING_VALUES: readonly StarRating[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const RATING_SCALE = 10;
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
  return {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
    8: 0,
    9: 0,
    10: 0,
  };
}

export function createEmptyReviewsData(): AnimeReviewsData {
  return {
    scale: RATING_SCALE,
    ratingCounts: createEmptyRatingCounts(),
    reviews: [],
  };
}

export function isValidStarRating(value: unknown): value is StarRating {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 10
  );
}

/** Converts legacy 1–5 star ratings to the canonical 1–10 scale. */
function convertLegacyRating(value: unknown): StarRating | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded >= 1 && rounded <= 5) {
    return (rounded * 2) as StarRating;
  }
  return null;
}

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function sanitizeReview(raw: unknown, isScale10: boolean): AnimeReview | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const rating = isScale10
    ? isValidStarRating(candidate.rating)
      ? candidate.rating
      : null
    : convertLegacyRating(candidate.rating);
  if (!rating) return null;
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
    rating,
    text,
    createdAt,
  };
}

export function parseReviewsData(raw: string | null): AnimeReviewsData {
  if (!raw) return createEmptyReviewsData();
  try {
    const parsed = JSON.parse(raw) as unknown;
    // Legacy array format was always 1–5 star ratings.
    if (Array.isArray(parsed)) {
      const reviews = parsed
        .map((item) => sanitizeReview(item, false))
        .filter((item): item is AnimeReview => item !== null);
      const ratingCounts = createEmptyRatingCounts();
      for (const review of reviews) {
        ratingCounts[review.rating] += 1;
      }
      return { scale: RATING_SCALE, ratingCounts, reviews };
    }
    if (!parsed || typeof parsed !== 'object') {
      return createEmptyReviewsData();
    }
    const obj = parsed as Record<string, unknown>;
    const rawCounts = obj.ratingCounts as Record<string, unknown> | undefined;
    const hasHighBucket = Boolean(
      rawCounts &&
        typeof rawCounts === 'object' &&
        ([6, 7, 8, 9, 10] as const).some((k) => k in rawCounts || String(k) in rawCounts)
    );
    const isScale10 = obj.scale === RATING_SCALE || hasHighBucket;

    const reviews = Array.isArray(obj.reviews)
      ? obj.reviews
          .map((item) => sanitizeReview(item, isScale10))
          .filter((item): item is AnimeReview => item !== null)
      : [];

    const ratingCounts = createEmptyRatingCounts();
    if (rawCounts && typeof rawCounts === 'object') {
      if (isScale10) {
        for (const score of STAR_ROWS) {
          ratingCounts[score] = sanitizeCount(rawCounts[score] ?? rawCounts[String(score)]);
        }
      } else {
        // Legacy 1–5 bucket counts map to even 2, 4, 6, 8, 10 buckets.
        for (const legacyStar of [1, 2, 3, 4, 5] as const) {
          const mapped = (legacyStar * 2) as StarRating;
          ratingCounts[mapped] = sanitizeCount(
            rawCounts[legacyStar] ?? rawCounts[String(legacyStar)]
          );
        }
      }
    } else {
      for (const review of reviews) {
        ratingCounts[review.rating] += 1;
      }
    }
    return { scale: RATING_SCALE, ratingCounts, reviews };
  } catch {
    return createEmptyReviewsData();
  }
}

export function computeRatingSummary(data: AnimeReviewsData): RatingSummary {
  const distribution = createEmptyRatingCounts();
  let totalCount = 0;
  let weightedSum = 0;
  for (const score of STAR_ROWS) {
    const count = sanitizeCount(data.ratingCounts[score]);
    distribution[score] = count;
    totalCount += count;
    weightedSum += count * score;
  }

  const average =
    totalCount > 0 ? Math.round((weightedSum / totalCount) * 10) / 10 : 0;

  const percentages = createEmptyRatingCounts();
  for (const score of STAR_ROWS) {
    percentages[score] =
      totalCount > 0 ? Math.round((distribution[score] / totalCount) * 100) : 0;
  }

  return { average, totalCount, distribution, percentages };
}

export function applyUserRating(
  data: AnimeReviewsData,
  nextRating: StarRating,
  previousUserRating: StarRating | null
): AnimeReviewsData {
  const ratingCounts: RatingDistribution = {
    ...createEmptyRatingCounts(),
    ...data.ratingCounts,
  };
  if (previousUserRating && ratingCounts[previousUserRating] > 0) {
    ratingCounts[previousUserRating] -= 1;
  }
  ratingCounts[nextRating] += 1;
  return {
    scale: RATING_SCALE,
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
      scale: RATING_SCALE,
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
    return { ok: false, error: 'Please select a rating from 1 to 10 before submitting.' };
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
    const payload: AnimeReviewsData = {
      ...data,
      scale: RATING_SCALE,
    };
    target.setItem(getReviewsStorageKey(animeId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Loads the user's rating on the canonical 1–10 scale.
 * New values are stored as JSON `{ value, scale: 10 }` so a 1–10 score of 1–5
 * is never misread as a legacy 5-star rating. Legacy bare values 1–5 convert via `* 2`.
 */
export function loadUserAnimeRating(
  animeId: string,
  storage?: ReviewStorageLike | null
): StarRating | null {
  const target = getBrowserStorage(storage);
  if (!target || !animeId) return null;
  try {
    const raw = target.getItem(getUserRatingStorageKey(animeId));
    if (!raw) return null;
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed) as { value?: unknown; scale?: unknown };
      if (parsed && parsed.scale === RATING_SCALE && isValidStarRating(parsed.value)) {
        return parsed.value;
      }
      if (parsed && parsed.scale === 5) {
        return convertLegacyRating(parsed.value);
      }
      return null;
    }
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) return null;
    if (numeric >= 1 && numeric <= 5) {
      return convertLegacyRating(numeric);
    }
    return isValidStarRating(numeric) ? numeric : null;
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
    if (rating === null) {
      target.removeItem(key);
    } else if (isValidStarRating(rating)) {
      target.setItem(
        key,
        JSON.stringify({ value: rating, scale: RATING_SCALE })
      );
    }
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
