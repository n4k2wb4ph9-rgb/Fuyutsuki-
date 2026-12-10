export const PLAYER_CONTROLS_HIDE_DELAY_MS = 3000;
export const PLAYER_LANDSCAPE_OVERLAY_HIDE_DELAY_MS = 2500;
export const AMBIENT_SYNC_DRIFT_THRESHOLD_SECONDS = 0.35;

export function formatPlayerClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRemainingClock(
  currentTime: number,
  duration: number
): string {
  if (!Number.isFinite(duration) || duration <= 0) {
    return '-0:00';
  }
  const safeCurrent =
    Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const remaining = Math.max(0, duration - safeCurrent);
  return `-${formatPlayerClock(remaining)}`;
}

export interface PlayerAutoHideInput {
  isPlaying: boolean;
  openMenu: string | null;
  isScrubbing: boolean;
  isHoveringControls: boolean;
}

export function shouldAutoHidePlayerControls({
  isPlaying,
  openMenu,
  isScrubbing,
  isHoveringControls,
}: PlayerAutoHideInput): boolean {
  return isPlaying && openMenu === null && !isScrubbing && !isHoveringControls;
}

export function resolveScreenTapAction(
  controlsVisible: boolean
): 'reveal' | 'toggle-play' {
  return controlsVisible ? 'toggle-play' : 'reveal';
}

export interface LandscapeDetectionInput {
  orientationLandscape: boolean;
  width: number;
  height: number;
  isCoarsePointer?: boolean;
}

/**
 * Determines when a mobile device is turned sideways into landscape playback
 * mode so video switches to edge-to-edge fill and full UI fades out, while
 * keeping portrait mobile and standard desktop viewports in normal Apple Music mode.
 */
export function isLandscapePhoneViewport({
  orientationLandscape,
  width,
  height,
  isCoarsePointer = false,
}: LandscapeDetectionInput): boolean {
  if (!orientationLandscape) return false;
  if (height <= 560) return true;
  if (isCoarsePointer && width < 1024) return true;
  return false;
}

/**
 * Returns true when the muted ambient background <video> has drifted far enough
 * from the foreground <video> to require a hard time resync.
 */
export function shouldCorrectAmbientDrift(
  mainTime: number,
  ambientTime: number,
  thresholdSeconds: number = AMBIENT_SYNC_DRIFT_THRESHOLD_SECONDS
): boolean {
  if (!Number.isFinite(mainTime) || !Number.isFinite(ambientTime)) return false;
  return Math.abs(mainTime - ambientTime) > thresholdSeconds;
}

/**
 * Resolves what happens when the user taps the screen in sideways landscape mode:
 * tapping hides/reveals only the lightweight Play/Pause overlay briefly.
 */
export function resolveLandscapeScreenTap(overlayVisible: boolean): {
  nextOverlayVisible: boolean;
  shouldScheduleHide: boolean;
} {
  if (!overlayVisible) {
    return { nextOverlayVisible: true, shouldScheduleHide: true };
  }
  return { nextOverlayVisible: false, shouldScheduleHide: false };
}
