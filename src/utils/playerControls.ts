export const PLAYER_CONTROLS_HIDE_DELAY_MS = 3000;
export const PAUSE_IDLE_OVERLAY_DELAY_MS = 10000;
export const HOLD_2X_THRESHOLD_MS = 500;
export const HOLD_2X_CANCEL_DISTANCE_PX = 10;
export const PLAYER_LANDSCAPE_OVERLAY_HIDE_DELAY_MS = 2500;
export const AMBIENT_SYNC_DRIFT_THRESHOLD_SECONDS = 0.35;

export interface Hold2xEligibilityInput {
  isPlaying: boolean;
  isLocked: boolean;
  activeSidePanelOpen: boolean;
  subtitlesDrawerOpen: boolean;
  openMenu: string | null;
  isScrubbing: boolean;
  isBufferingOverlayVisible: boolean;
  hasResolutionError: boolean;
  currentPlaybackRate: number;
}

export function shouldEngageHold2x({
  isPlaying,
  isLocked,
  activeSidePanelOpen,
  subtitlesDrawerOpen,
  openMenu,
  isScrubbing,
  isBufferingOverlayVisible,
  hasResolutionError,
  currentPlaybackRate,
}: Hold2xEligibilityInput): boolean {
  return (
    isPlaying &&
    !isLocked &&
    !activeSidePanelOpen &&
    !subtitlesDrawerOpen &&
    openMenu === null &&
    !isScrubbing &&
    !isBufferingOverlayVisible &&
    !hasResolutionError &&
    Number.isFinite(currentPlaybackRate) &&
    currentPlaybackRate < 2
  );
}

export function didPointerExceedHoldSlop(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  maxDistance: number = HOLD_2X_CANCEL_DISTANCE_PX
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) > maxDistance;
}

export interface PauseIdleEligibilityInput {
  isPlaying: boolean;
  hasStartedPlayback: boolean;
  isBufferingOverlayVisible: boolean;
  hasResolutionError: boolean;
  activeSidePanelOpen: boolean;
  isLocked: boolean;
  isScrubbing: boolean;
  openMenu: string | null;
}

export function shouldShowPauseIdleOverlay({
  isPlaying,
  hasStartedPlayback,
  isBufferingOverlayVisible,
  hasResolutionError,
  activeSidePanelOpen,
  isLocked,
  isScrubbing,
  openMenu,
}: PauseIdleEligibilityInput): boolean {
  return (
    !isPlaying &&
    hasStartedPlayback &&
    !isBufferingOverlayVisible &&
    !hasResolutionError &&
    !activeSidePanelOpen &&
    !isLocked &&
    !isScrubbing &&
    openMenu === null
  );
}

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

export type VideoAspectRatioMode = 'contain' | 'cover' | 'fill' | '16:9';

export const ASPECT_RATIO_OPTIONS: Array<{
  id: VideoAspectRatioMode;
  label: string;
}> = [
  { id: 'contain', label: 'Fit' },
  { id: 'cover', label: 'Fill' },
  { id: 'fill', label: 'Stretch' },
  { id: '16:9', label: '16:9' },
];

export function cycleAspectRatio(
  current: VideoAspectRatioMode
): VideoAspectRatioMode {
  const idx = ASPECT_RATIO_OPTIONS.findIndex((opt) => opt.id === current);
  if (idx === -1) return 'cover';
  return ASPECT_RATIO_OPTIONS[(idx + 1) % ASPECT_RATIO_OPTIONS.length].id;
}

export const PLAYBACK_SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function formatAppleTvClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function clampSeekSeconds(targetSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(targetSeconds)) return 0;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return Math.max(0, targetSeconds);
  }
  return Math.max(0, Math.min(durationSeconds, targetSeconds));
}

export function shouldRotatePortraitStage(
  viewportWidth: number,
  viewportHeight: number
): boolean {
  if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) {
    return false;
  }
  return viewportHeight > viewportWidth && viewportWidth > 0;
}

export function computeRotatedScrubPercent({
  clientX,
  clientY,
  rect,
  isRotatedLandscape,
}: {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
  isRotatedLandscape: boolean;
}): number {
  if (isRotatedLandscape) {
    if (rect.height <= 0) return 0;
    return Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  }
  if (rect.width <= 0) return 0;
  return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
}

type OrientationWithLock = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  unlock?: () => void;
};

export async function requestBrowserLandscape(
  targetEl?: HTMLElement | null,
  options?: { skipFullscreen?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  // Request fullscreen when on a portrait or touch viewport (Android Chrome requires fullscreen for orientation.lock)
  const shouldEnterFullscreen =
    !options?.skipFullscreen &&
    (window.innerHeight > window.innerWidth ||
      Boolean(window.matchMedia?.('(pointer: coarse)').matches));
  const el = targetEl ?? document.documentElement;
  const anyEl = el as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };

  if (shouldEnterFullscreen && !document.fullscreenElement) {
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else if (typeof anyEl.webkitRequestFullscreen === 'function') {
        await anyEl.webkitRequestFullscreen();
      }
    } catch {
      // iOS Safari or blocked fullscreen — continue to orientation lock / CSS landscape stage
    }
  }

  try {
    const orientation = window.screen?.orientation as OrientationWithLock | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      return true;
    }
  } catch {
    // Expected on desktop browsers and iOS Safari where orientation.lock is unsupported
  }

  return false;
}

export async function releaseBrowserLandscape(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  try {
    const orientation = window.screen?.orientation as OrientationWithLock | undefined;
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // Ignore unsupported unlock
  }

  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  if (document.fullscreenElement || doc.webkitFullscreenElement) {
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore exit fullscreen failure
    }
  }
}


