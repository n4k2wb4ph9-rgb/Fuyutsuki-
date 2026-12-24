import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUserRating,
  clearAllUserRatingHighlights,
  computeRatingSummary,
  createEmptyRatingCounts,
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

test('computeRatingSummary handles empty state and 1-10 weighted distribution', () => {
  const empty = computeRatingSummary(createEmptyReviewsData());
  assert.equal(empty.average, 0);
  assert.equal(empty.totalCount, 0);
  assert.equal(empty.percentages[10], 0);

  const summary = computeRatingSummary({
    scale: 10,
    ratingCounts: {
      ...createEmptyRatingCounts(),
      10: 10,
      8: 8,
      6: 2,
      4: 1,
    },
    reviews: [],
  });
  assert.equal(summary.totalCount, 21);
  assert.equal(summary.average, 8.6);
  assert.equal(summary.percentages[10], 48);
  assert.equal(summary.percentages[1], 0);
});

test('applyUserRating adds a new rating and replaces a prior user rating without double-counting', () => {
  const base = createEmptyReviewsData();
  const afterFirst = applyUserRating(base, 10, null);
  assert.equal(afterFirst.ratingCounts[10], 1);
  assert.equal(computeRatingSummary(afterFirst).totalCount, 1);

  const afterChange = applyUserRating(afterFirst, 6, 10);
  assert.equal(afterChange.ratingCounts[10], 0);
  assert.equal(afterChange.ratingCounts[6], 1);
  assert.equal(computeRatingSummary(afterChange).totalCount, 1);
  assert.equal(computeRatingSummary(afterChange).average, 6);
});

test('prependReview prepends new review and keeps rating count accurate on 1-10 scale', () => {
  const initial = createEmptyReviewsData();
  const first = prependReview(
    initial,
    { username: 'Alex', rating: 8, text: 'Great animation!', createdAt: 1000 },
    null
  );
  const second = prependReview(
    first.nextData,
    { username: 'You', rating: 9, text: 'Even better on rewatch.', createdAt: 2000 },
    null
  );
  assert.equal(second.nextData.reviews.length, 2);
  assert.equal(second.nextData.reviews[0].username, 'You');
  assert.equal(second.nextData.reviews[1].username, 'Alex');
  assert.equal(computeRatingSummary(second.nextData).totalCount, 2);
  assert.equal(computeRatingSummary(second.nextData).average, 8.5);
});

test('validateReviewDraft validates 1-10 ratings and non-empty text', () => {
  assert.equal(validateReviewDraft(null, 'Good').ok, false);
  assert.equal(validateReviewDraft(11, 'Good').ok, false);
  assert.equal(validateReviewDraft(0, 'Good').ok, false);
  assert.equal(validateReviewDraft(10, '   ').ok, false);
  const valid = validateReviewDraft(9, '  Awesome show!  ');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.rating, 9);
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

test('legacy 5-star ratings migrate on read without double-converting new 1-10 scores', () => {
  const storage = createMemoryStorage();
  storage.setItem(getUserRatingStorageKey('legacy-4'), '4');
  assert.equal(loadUserAnimeRating('legacy-4', storage), 8);

  // Saving a canonical 1-10 rating of 4 must stay 4 (not become 8).
  saveUserAnimeRating('modern-4', 4, storage);
  assert.equal(loadUserAnimeRating('modern-4', storage), 4);

  // Legacy array review data converts 4 -> 8
  const legacyParsed = parseReviewsData(
    JSON.stringify([{ username: 'Legacy', rating: 4, text: 'Still works', createdAt: 5000 }])
  );
  assert.equal(legacyParsed.reviews.length, 1);
  assert.equal(legacyParsed.reviews[0].rating, 8);
  assert.equal(legacyParsed.ratingCounts[8], 1);

  // Legacy 1-5 object counts convert cleanly
  const legacyObj = parseReviewsData(
    JSON.stringify({
      ratingCounts: { 5: 2, 4: 1, 3: 0, 2: 0, 1: 1 },
      reviews: [{ username: 'Old', rating: 5, text: 'Classic', createdAt: 1000 }],
    })
  );
  assert.equal(legacyObj.ratingCounts[10], 2);
  assert.equal(legacyObj.ratingCounts[8], 1);
  assert.equal(legacyObj.ratingCounts[2], 1);
  assert.equal(legacyObj.reviews[0].rating, 10);
});

test('storage helpers persist reviews_${animeId} and clear only user rating highlights on logout', () => {
  const storage = createMemoryStorage();
  const animeId = '21459';
  const { nextData } = prependReview(
    createEmptyReviewsData(),
    { username: 'Momo', rating: 10, text: 'Peak shonen!', createdAt: 10_000 },
    null
  );
  saveAnimeReviewsData(animeId, nextData, storage);
  saveUserAnimeRating(animeId, 10, storage);
  saveUserAnimeRating('20954', 7, storage);

  assert.ok(storage.map.has(getReviewsStorageKey(animeId)));
  assert.ok(storage.map.has(getUserRatingStorageKey(animeId)));

  clearAllUserRatingHighlights(storage);

  assert.equal(loadUserAnimeRating(animeId, storage), null);
  assert.equal(loadUserAnimeRating('20954', storage), null);
  const retained = loadAnimeReviewsData(animeId, storage);
  assert.equal(retained.reviews.length, 1);
  assert.equal(retained.reviews[0].username, 'Momo');
  assert.equal(retained.ratingCounts[10], 1);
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
