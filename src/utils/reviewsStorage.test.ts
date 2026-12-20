import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUserRating,
  clearAllUserRatingHighlights,
  computeRatingSummary,
  createEmptyReviewsData,
  extractYouTubeEmbedUrl,
  formatRelativeTime,
  getReviewsStorageKey,
  getUserRatingStorageKey,
  loadAnimeReviewsData,
  loadUserAnimeRating,
  parseReviewsData,
  prependReview,
  saveAnimeReviewsData,
  saveUserAnimeRating,
  validateReviewDraft,
  type ReviewStorageLike,
} from './reviewsStorage';

function createMemoryStorage(): ReviewStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    get length() {
      return map.size;
    },
    key: (index) => Array.from(map.keys())[index] ?? null,
  };
}

test('computeRatingSummary handles empty state and weighted distribution', () => {
  const empty = computeRatingSummary(createEmptyReviewsData());
  assert.equal(empty.average, 0);
  assert.equal(empty.totalCount, 0);
  assert.equal(empty.percentages[5], 0);

  const summary = computeRatingSummary({
    ratingCounts: { 5: 10, 4: 8, 3: 2, 2: 1, 1: 0 },
    reviews: [],
  });
  assert.equal(summary.totalCount, 21);
  assert.equal(summary.average, 4.3);
  assert.equal(summary.percentages[5], 48);
  assert.equal(summary.percentages[1], 0);
});

test('applyUserRating adds a new rating and replaces a prior user rating without double-counting', () => {
  const base = createEmptyReviewsData();
  const afterFirst = applyUserRating(base, 5, null);
  assert.equal(afterFirst.ratingCounts[5], 1);
  assert.equal(computeRatingSummary(afterFirst).totalCount, 1);

  const afterChange = applyUserRating(afterFirst, 3, 5);
  assert.equal(afterChange.ratingCounts[5], 0);
  assert.equal(afterChange.ratingCounts[3], 1);
  assert.equal(computeRatingSummary(afterChange).totalCount, 1);
  assert.equal(computeRatingSummary(afterChange).average, 3);
});

test('prependReview prepends new review and keeps rating count accurate', () => {
  const initial = createEmptyReviewsData();
  const first = prependReview(
    initial,
    { username: 'Alex', rating: 4, text: 'Great animation!', createdAt: 1000 },
    null
  );
  const second = prependReview(
    first.nextData,
    { username: 'You', rating: 5, text: 'Even better on rewatch.', createdAt: 2000 },
    null
  );
  assert.equal(second.nextData.reviews.length, 2);
  assert.equal(second.nextData.reviews[0].username, 'You');
  assert.equal(second.nextData.reviews[1].username, 'Alex');
  assert.equal(computeRatingSummary(second.nextData).totalCount, 2);
  assert.equal(computeRatingSummary(second.nextData).average, 4.5);
});

test('validateReviewDraft rejects missing rating or empty text', () => {
  assert.equal(validateReviewDraft(null, 'Good').ok, false);
  assert.equal(validateReviewDraft(5, '   ').ok, false);
  const valid = validateReviewDraft(4, '  Awesome show!  ');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.rating, 4);
    assert.equal(valid.text, 'Awesome show!');
  }
});

test('formatRelativeTime formats seconds, minutes, hours, days, months, and years', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTime(now - 20_000, now), 'Just now');
  assert.equal(formatRelativeTime(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatRelativeTime(now - 3 * 3600_000, now), '3h ago');
  assert.equal(formatRelativeTime(now - 4 * 86_400_000, now), '4d ago');
  assert.equal(formatRelativeTime(now - 9 * 30 * 86_400_000, now), '9mo ago');
  assert.equal(formatRelativeTime(now - 2 * 365 * 86_400_000, now), '2y ago');
});

test('storage helpers persist reviews_${animeId} and clear only user rating highlights on logout', () => {
  const storage = createMemoryStorage();
  const animeId = '21459';
  const { nextData } = prependReview(
    createEmptyReviewsData(),
    { username: 'Momo', rating: 5, text: 'Peak shonen!', createdAt: 10_000 },
    null
  );
  saveAnimeReviewsData(animeId, nextData, storage);
  saveUserAnimeRating(animeId, 5, storage);
  saveUserAnimeRating('20954', 4, storage);

  assert.ok(storage.map.has(getReviewsStorageKey(animeId)));
  assert.ok(storage.map.has(getUserRatingStorageKey(animeId)));

  // Legacy array format parses cleanly too
  const legacyParsed = parseReviewsData(
    JSON.stringify([{ username: 'Legacy', rating: 4, text: 'Still works', createdAt: 5000 }])
  );
  assert.equal(legacyParsed.reviews.length, 1);
  assert.equal(legacyParsed.ratingCounts[4], 1);

  clearAllUserRatingHighlights(storage);

  assert.equal(loadUserAnimeRating(animeId, storage), null);
  assert.equal(loadUserAnimeRating('20954', storage), null);
  const retained = loadAnimeReviewsData(animeId, storage);
  assert.equal(retained.reviews.length, 1);
  assert.equal(retained.reviews[0].username, 'Momo');
  assert.equal(retained.ratingCounts[5], 1);
});

test('extractYouTubeEmbedUrl parses watch, short, and embed links safely', () => {
  assert.equal(
    extractYouTubeEmbedUrl('https://www.youtube.com/watch?v=AhqVltWDqFA'),
    'https://www.youtube-nocookie.com/embed/AhqVltWDqFA?autoplay=1&rel=0'
  );
  assert.equal(
    extractYouTubeEmbedUrl('https://youtu.be/WxCJMYbGtzA'),
    'https://www.youtube-nocookie.com/embed/WxCJMYbGtzA?autoplay=1&rel=0'
  );
  assert.equal(extractYouTubeEmbedUrl('javascript:alert(1)'), null);
  assert.equal(extractYouTubeEmbedUrl('https://example.com/video'), null);
});
