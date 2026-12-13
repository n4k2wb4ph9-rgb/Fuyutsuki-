import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMBIENT_SYNC_DRIFT_THRESHOLD_SECONDS,
  formatPlayerClock,
  formatRemainingClock,
  isLandscapePhoneViewport,
  PLAYER_CONTROLS_HIDE_DELAY_MS,
  PLAYER_LANDSCAPE_OVERLAY_HIDE_DELAY_MS,
  resolveLandscapeScreenTap,
  resolveScreenTapAction,
  shouldAutoHidePlayerControls,
  shouldCorrectAmbientDrift,
} from './playerControls';

test('formatPlayerClock renders Apple Music style timestamps', () => {
  assert.equal(formatPlayerClock(0), '0:00');
  assert.equal(formatPlayerClock(13), '0:13');
  assert.equal(formatPlayerClock(231), '3:51');
  assert.equal(formatPlayerClock(3661), '1:01:01');
  assert.equal(formatPlayerClock(-5), '0:00');
  assert.equal(formatPlayerClock(Number.NaN), '0:00');
});

test('formatRemainingClock formats remaining countdown with leading minus', () => {
  assert.equal(formatRemainingClock(13, 231), '-3:38');
  assert.equal(formatRemainingClock(0, 0), '-0:00');
  assert.equal(formatRemainingClock(300, 231), '-0:00');
});

test('shouldAutoHidePlayerControls enforces 3s hide rules only during active unobstructed playback', () => {
  assert.equal(PLAYER_CONTROLS_HIDE_DELAY_MS, 3000);
  assert.equal(
    shouldAutoHidePlayerControls({
      isPlaying: true,
      openMenu: null,
      isScrubbing: false,
      isHoveringControls: false,
    }),
    true
  );
  assert.equal(
    shouldAutoHidePlayerControls({
      isPlaying: false,
      openMenu: null,
      isScrubbing: false,
      isHoveringControls: false,
    }),
    false
  );
  assert.equal(
    shouldAutoHidePlayerControls({
      isPlaying: true,
      openMenu: 'settings',
      isScrubbing: false,
      isHoveringControls: false,
    }),
    false
  );
  assert.equal(
    shouldAutoHidePlayerControls({
      isPlaying: true,
      openMenu: null,
      isScrubbing: true,
      isHoveringControls: false,
    }),
    false
  );
  assert.equal(
    shouldAutoHidePlayerControls({
      isPlaying: true,
      openMenu: null,
      isScrubbing: false,
      isHoveringControls: true,
    }),
    false
  );
});

test('resolveScreenTapAction reveals hidden controls first instead of toggling playback', () => {
  assert.equal(resolveScreenTapAction(false), 'reveal');
  assert.equal(resolveScreenTapAction(true), 'toggle-play');
});

test('isLandscapePhoneViewport detects sideways phones and keeps portrait & desktop visible', () => {
  assert.equal(
    isLandscapePhoneViewport({
      orientationLandscape: true,
      width: 844,
      height: 390,
    }),
    true
  );
  assert.equal(
    isLandscapePhoneViewport({
      orientationLandscape: true,
      width: 932,
      height: 430,
      isCoarsePointer: true,
    }),
    true
  );
  assert.equal(
    isLandscapePhoneViewport({
      orientationLandscape: false,
      width: 390,
      height: 844,
    }),
    false
  );
  assert.equal(
    isLandscapePhoneViewport({
      orientationLandscape: true,
      width: 1440,
      height: 900,
      isCoarsePointer: false,
    }),
    false
  );
});

test('shouldCorrectAmbientDrift detects drift exceeding threshold cleanly', () => {
  assert.equal(shouldCorrectAmbientDrift(10.0, 10.1), false);
  assert.equal(shouldCorrectAmbientDrift(10.0, 10.35), false);
  assert.equal(
    shouldCorrectAmbientDrift(10.0, 10.5, AMBIENT_SYNC_DRIFT_THRESHOLD_SECONDS),
    true
  );
  assert.equal(shouldCorrectAmbientDrift(Number.NaN, 10), false);
});

test('resolveLandscapeScreenTap reveals play/pause briefly and dismisses on second tap', () => {
  assert.equal(PLAYER_LANDSCAPE_OVERLAY_HIDE_DELAY_MS, 2500);
  assert.deepEqual(resolveLandscapeScreenTap(false), {
    nextOverlayVisible: true,
    shouldScheduleHide: true,
  });
  assert.deepEqual(resolveLandscapeScreenTap(true), {
    nextOverlayVisible: false,
    shouldScheduleHide: false,
  });
});

test('cycleAspectRatio, formatAppleTvClock, and clampSeekSeconds work cleanly', async () => {
  const {
    cycleAspectRatio,
    formatAppleTvClock,
    clampSeekSeconds,
    PLAYBACK_SPEED_OPTIONS,
  } = await import('./playerControls');

  assert.equal(cycleAspectRatio('contain'), 'cover');
  assert.equal(cycleAspectRatio('cover'), 'fill');
  assert.equal(cycleAspectRatio('fill'), '16:9');
  assert.equal(cycleAspectRatio('16:9'), 'contain');

  assert.equal(formatAppleTvClock(0), '00:00');
  assert.equal(formatAppleTvClock(150), '02:30');
  assert.equal(formatAppleTvClock(3765), '1:02:45');

  assert.equal(clampSeekSeconds(-10, 120), 0);
  assert.equal(clampSeekSeconds(145, 120), 120);
  assert.equal(clampSeekSeconds(42, 120), 42);
  assert.ok(PLAYBACK_SPEED_OPTIONS.includes(1));
});

test('shouldRotatePortraitStage & computeRotatedScrubPercent handle portrait phones in landscape player', async () => {
  const { shouldRotatePortraitStage, computeRotatedScrubPercent } = await import(
    './playerControls'
  );

  assert.equal(shouldRotatePortraitStage(390, 844), true);
  assert.equal(shouldRotatePortraitStage(844, 390), false);
  assert.equal(shouldRotatePortraitStage(1440, 900), false);

  assert.equal(
    computeRotatedScrubPercent({
      clientX: 250,
      clientY: 100,
      rect: { left: 100, top: 800, width: 300, height: 10 },
      isRotatedLandscape: false,
    }),
    0.5
  );

  assert.equal(
    computeRotatedScrubPercent({
      clientX: 40,
      clientY: 450,
      rect: { left: 30, top: 50, width: 10, height: 800 },
      isRotatedLandscape: true,
    }),
    0.5
  );
});


