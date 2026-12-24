import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DOMINANT_COLOR,
  buildShareFilename,
  buildShareTitle,
  canAutoCompleteOnWatch,
  computeCardScale,
  deriveCardStatus,
  extractDominantColor,
  formatCardDate,
  isBackFaceVisible,
  normalizeCardSlug,
  shouldPreserveCompletedAt,
  snapRotationAngle,
  truncateUsername,
} from './collectibleCard.ts';

test('formatCardDate formats valid timestamps in lowercase en-US and hides invalid values', () => {
  const ts = Date.UTC(2026, 10, 8, 12, 0, 0);
  assert.equal(formatCardDate(ts), 'nov 8, 2026');
  assert.equal(formatCardDate(null), null);
  assert.equal(formatCardDate(undefined), null);
  assert.equal(formatCardDate(0), null);
  assert.equal(formatCardDate(-100), null);
  assert.equal(formatCardDate(Number.NaN), null);
});

test('deriveCardStatus maps statuses cleanly', () => {
  assert.equal(deriveCardStatus({ status: 'completed', completedAt: 1000 }), 'completed');
  assert.equal(deriveCardStatus({ status: 'watching', currentEpisode: 7 }), 'watching · ep 7');
  assert.equal(deriveCardStatus({ status: 'rewatching', currentEpisode: 2 }), 'watching · ep 2');
  assert.equal(deriveCardStatus({ status: 'watching', currentEpisode: null }), 'watching');
  assert.equal(deriveCardStatus({ status: 'planToWatch' }), 'not started');
  assert.equal(deriveCardStatus({ status: 'dropped' }), 'not started');
  assert.equal(deriveCardStatus({ status: 'paused' }), 'not started');
  assert.equal(deriveCardStatus({ status: null }), 'not started');
});

test('canAutoCompleteOnWatch enforces FINISHED metadata, final episode, and >=90% or ended', () => {
  // Valid final episode of finished show at 90%
  assert.equal(
    canAutoCompleteOnWatch({
      totalEpisodes: 22,
      animeStatus: 'FINISHED',
      currentEpisode: 22,
      currentTime: 1080,
      duration: 1200,
    }),
    true
  );

  // Valid ended event
  assert.equal(
    canAutoCompleteOnWatch({
      totalEpisodes: 12,
      animeStatus: 'FINISHED',
      currentEpisode: 12,
      ended: true,
    }),
    true
  );

  // Movie auto-completes at >=90%
  assert.equal(
    canAutoCompleteOnWatch({
      isMovie: true,
      currentTime: 5400,
      duration: 6000,
    }),
    true
  );

  // Rejects ongoing/releasing shows
  assert.equal(
    canAutoCompleteOnWatch({
      totalEpisodes: 12,
      animeStatus: 'RELEASING',
      currentEpisode: 12,
      ended: true,
    }),
    false
  );

  // Rejects unknown episode count
  assert.equal(
    canAutoCompleteOnWatch({
      totalEpisodes: null,
      animeStatus: 'FINISHED',
      currentEpisode: 12,
      ended: true,
    }),
    false
  );

  // Rejects non-final episode
  assert.equal(
    canAutoCompleteOnWatch({
      totalEpisodes: 22,
      animeStatus: 'FINISHED',
      currentEpisode: 21,
      ended: true,
    }),
    false
  );

  // Rejects <90% without ended
  assert.equal(
    canAutoCompleteOnWatch({
      totalEpisodes: 22,
      animeStatus: 'FINISHED',
      currentEpisode: 22,
      currentTime: 1000,
      duration: 1200,
      ended: false,
    }),
    false
  );
});

test('shouldPreserveCompletedAt keeps the first valid completion date', () => {
  assert.deepEqual(shouldPreserveCompletedAt(null, 5000), { value: 5000, preserved: false });
  assert.deepEqual(shouldPreserveCompletedAt(2000, 9000), { value: 2000, preserved: true });
});

test('slug, filename, share title, and username helpers behave safely', () => {
  assert.equal(normalizeCardSlug("Frieren: Beyond Journey's End!"), 'frieren-beyond-journey-s-end');
  assert.equal(buildShareFilename('Your Lie in April'), 'fuyutsuki-your-lie-in-april.png');
  assert.equal(buildShareTitle('Your Lie in April', 10), 'Your Lie in April — 10/10 on Fuyutsuki');
  assert.equal(buildShareTitle('Your Lie in April', null), 'Your Lie in April on Fuyutsuki');
  assert.equal(truncateUsername(''), 'Guest');
  assert.equal(truncateUsername('Potionpond'), 'Potionpond');
  assert.equal(truncateUsername('VeryLongAnimeFanUsername123', 16).length, 16);
});

test('rotation, face visibility, scale, and dominant color helpers', () => {
  assert.equal(snapRotationAngle(80), 0);
  assert.equal(snapRotationAngle(110), 180);
  assert.equal(snapRotationAngle(-130), -180);
  assert.equal(isBackFaceVisible(0), false);
  assert.equal(isBackFaceVisible(180), true);
  assert.equal(isBackFaceVisible(-180), true);
  assert.equal(computeCardScale(812, false), 1);
  assert.equal(computeCardScale(1200, false), 1);
  assert.equal(computeCardScale(1200, true), 1.2);

  // All transparent falls back safely
  assert.deepEqual(extractDominantColor([0, 0, 0, 0, 255, 255, 255, 0]), DEFAULT_DOMINANT_COLOR);

  // Saturated blue pixels produce blue dominant color
  const color = extractDominantColor([
    40, 120, 210, 255,
    50, 130, 220, 255,
  ]);
  assert.ok(color.b > color.r);
  assert.match(color.hex, /^#[0-9a-f]{6}$/);
});
