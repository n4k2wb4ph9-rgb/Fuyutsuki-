import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type Hls from 'hls.js';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Captions,
  Check,
  CheckCircle2,
  ChevronLeft,
  CloudDownload,
  FastForward,
  Gauge,
  Info,
  ListVideo,
  Lock,
  Maximize2,
  MessageCircle,
  Minimize2,
  Pause,
  Play,
  RectangleHorizontal,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  SkipForward,
  Star,
  Unlock,
  Users,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildProxiedSubtitleUrl,
  choosePlaybackPlan,
  hasValidStreamUrl,
  isHlsStream,
  isP2PStream,
  P2P_STREAM_UNSUPPORTED_MESSAGE,
  resolveStreamClient,
  STREAM_PROVIDER_OPTIONS,
  STREAM_PROVIDERS_DOWN_MESSAGE,
  warmupStreamProvidersOnce,
  type ClientStreamResult,
  type ProviderStatusItem,
  type StreamProviderId,
  type StreamResolutionErrorPayload,
} from '../api/stream';
import {
  findActiveSkip,
  labelForSkipType,
  loadSkipTimesForEpisode,
  type AniSkipInterval,
} from '../api/aniskip';
import type { EpisodeItem, SeasonData } from '../types/anime';
import {
  ASPECT_RATIO_OPTIONS,
  clampSeekSeconds,
  computeRotatedScrubPercent,
  cycleAspectRatio,
  formatAppleTvClock,
  formatPlayerClock,
  HOLD_2X_THRESHOLD_MS,
  PLAYER_CONTROLS_HIDE_DELAY_MS,
  PAUSE_IDLE_OVERLAY_DELAY_MS,
  PLAYBACK_SPEED_OPTIONS,
  didPointerExceedHoldSlop,
  releaseBrowserLandscape,
  requestBrowserLandscape,
  shouldAutoHidePlayerControls,
  shouldEngageHold2x,
  shouldRotatePortraitStage,
  shouldShowPauseIdleOverlay,
  type VideoAspectRatioMode,
} from '../utils/playerControls';
import {
  buildCustomSubtitleStyle,
  DEFAULT_PLAYER_SUBTITLE_APPEARANCE,
  extractTrackCode,
  findActiveSubtitleCue,
  getNormalizedLanguageName,
  groupSubtitlesByLanguage,
  parseSubtitleCues,
  type PlayerSubtitleAppearance,
  type PlayerSubtitleTrack,
  type SubtitleCue,
} from '../utils/subtitleParser';
import {
  computeSubtitlePreviewStyle,
  computeVideoTuningFilter,
  DEFAULT_VIDEO_TUNING,
  type VideoTuningSettings,
} from '../utils/settingsData';
import {
  buildPlayerMetadataBadges,
  buildTechnicalInfoData,
  formatReleaseYearRange,
  resolveContentAdvisoryDisplay,
  type ContentAdvisoryOverrideMap,
  type StreamVideoMetrics,
} from '../utils/playerMetadata';
import { VideoPlayer } from './VideoPlayer';
import { SubtitleSettingsOverlay } from './SubtitleSettingsOverlay';
import { PlayerBufferingOverlay } from './player/PlayerBufferingOverlay';
import { PlayerContentWarnings } from './player/PlayerContentWarnings';
import {
  PlayerAudioPanel,
  type PlayerAudioTrackItem,
} from './player/PlayerAudioPanel';
import { PlayerEpisodesPanel } from './player/PlayerEpisodesPanel';
import { PlayerYoureWatchingOverlay } from './player/PlayerYoureWatchingOverlay';
import { PlayerTechInfoOverlay } from './player/PlayerTechInfoOverlay';
import { PlayerVideoTuningPanel } from './player/PlayerVideoTuningPanel';
import { PlayerNextEpisodeCard } from './player/PlayerNextEpisodeCard';
import contentAdvisoryOverridesRaw from '../data/contentAdvisories.override.json';
import {
  fetchAnikuraComments,
  resolveAnikuraIds,
  type AnikuraComment,
  type AnikuraCommentsResult,
} from '../services/anikuraCatalog';

const CONTENT_ADVISORY_OVERRIDES = contentAdvisoryOverridesRaw as ContentAdvisoryOverrideMap;
const CONTENT_ADVISORY_DELAY_MS = 400;
const CONTENT_ADVISORY_DISPLAY_MS = 5000;
const NEXT_EPISODE_TRIGGER_SECONDS = 30;
const NEXT_EPISODE_COUNTDOWN_SECONDS = 12;

export { STREAM_PROVIDER_OPTIONS, type StreamProviderId };

interface QualityLevelOption {
  index: number;
  label: string;
}

interface HlsAudioOption {
  index: number;
  label: string;
}

export interface AppleTVPlayerProps {
  kitsuId?: number;
  anilistId?: number | string;
  /** MyAnimeList ID — preferred for AniSkip */
  malId?: number;
  tmdbId?: number;
  title: string;
  logoUrl?: string;
  releaseYear?: string;
  badges?: string[];
  seasonNumber?: number;
  episodeNumber: number;
  episodeTitle?: string;
  episodeDescription?: string;
  episodeLabel: string;
  posterUrl?: string;
  contentAdvisories?: string[];
  audioMode: 'SUB' | 'DUB';
  onAudioModeChange?: (mode: 'SUB' | 'DUB') => void;
  provider?: StreamProviderId;
  onProviderChange?: (provider: StreamProviderId) => void;
  autoSkipIntro?: boolean;
  autoplayNext?: boolean;
  subtitlesEnabled?: boolean;
  subtitleStyle?: import('../utils/settingsData').SubtitleStyleSettings;
  subtitleAppearance?: PlayerSubtitleAppearance;
  onSubtitleAppearanceChange?: (next: PlayerSubtitleAppearance) => void;
  videoTuning?: VideoTuningSettings;
  onVideoTuningChange?: (next: VideoTuningSettings) => void;
  volumeBoost?: number;
  seekStepSeconds?: number;
  nextEpisodeLabel?: string;
  onNextEpisode?: () => void;
  onBack?: () => void;
  backLabel?: string;
  theaterMode?: boolean;
  onToggleTheater?: () => void;
  onTimeProgress?: (progressPercent: number, currentTime: number, duration: number) => void;
  initialTime?: number;
  onNotify?: (message: string) => void;
  variant?: 'embedded' | 'fullscreen';
  className?: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  isWatched?: boolean;
  onToggleWatched?: () => void;
  seasons?: SeasonData[];
  episodes?: EpisodeItem[];
  onSelectEpisode?: (episodeNumber: number) => void;
  onSelectSeasonEpisode?: (seasonNumber: number, episodeNumber: number) => void;
  onOpenAnimeDetails?: () => void;
  onDownloadEpisode?: () => void;
  onWatchTogether?: () => void;
  isMovie?: boolean;
  ageRating?: string;
  playbackSpeed?: number;
  onPlaybackSpeedChange?: (speed: number) => void;
  getEpisodeProgress?: (seasonNumber: number, episodeNumber: number) => number;
  isEpisodeWatched?: (seasonNumber: number, episodeNumber: number) => boolean;
  nextEpisodeInfo?: {
    episodeNumber: number;
    title: string;
    imageUrl?: string;
  };
}

const FORBIDDEN_XHR_HEADERS = new Set(['referer', 'user-agent', 'origin', 'host']);

type OpenPlayerMenu =
  | 'audio'
  | 'speed'
  | 'episodes'
  | 'tech-info'
  | 'video-tuning'
  | 'more'
  | 'settings'
  | 'cast'
  | null;

export function AppleTVPlayer({
  kitsuId,
  anilistId,
  malId,
  tmdbId,
  title,
  logoUrl,
  releaseYear,
  badges,
  seasonNumber = 1,
  episodeNumber,
  episodeTitle,
  episodeDescription,
  episodeLabel,
  posterUrl,
  contentAdvisories,
  audioMode,
  onAudioModeChange,
  provider = 'auto',
  onProviderChange,
  autoSkipIntro = true,
  autoplayNext = true,
  subtitlesEnabled = true,
  subtitleStyle,
  subtitleAppearance,
  onSubtitleAppearanceChange,
  videoTuning,
  onVideoTuningChange,
  seekStepSeconds = 10,
  nextEpisodeLabel,
  onNextEpisode,
  onBack,
  backLabel = 'Back',
  onTimeProgress,
  initialTime = 0,
  onNotify,
  className = '',
  isFavorite = false,
  onToggleFavorite,
  isWatched = false,
  onToggleWatched,
  seasons = [],
  episodes = [],
  onSelectEpisode,
  onSelectSeasonEpisode,
  onOpenAnimeDetails,
  onDownloadEpisode,
  onWatchTogether,
  isMovie = false,
  ageRating,
  playbackSpeed,
  onPlaybackSpeedChange,
  getEpisodeProgress,
  isEpisodeWatched,
  nextEpisodeInfo,
}: AppleTVPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<number | null>(null);
  const lastReportedTimeRef = useRef<number>(-1);
  const initialTimeRef = useRef<number>(initialTime);
  const hasAppliedInitialSeekRef = useRef<boolean>(false);
  const bitplayRefreshRef = useRef(0);

  const [stream, setStream] = useState<ClientStreamResult | null>(null);
  const [nativeVideoUrl, setNativeVideoUrl] = useState<string | undefined>(undefined);
  const [resolutionError, setResolutionError] =
    useState<StreamResolutionErrorPayload | null>(null);
  const [providerStatuses, setProviderStatuses] = useState<ProviderStatusItem[]>([]);
  const [skipFirstAttempt, setSkipFirstAttempt] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  // Viewport tracking so opening the player immediately enters landscape mode
  // (using native orientation lock where supported, and a 90deg CSS landscape
  // stage fallback on portrait mobile devices such as iOS Safari).
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => {
    if (typeof window === 'undefined') return { width: 1280, height: 720 };
    return { width: window.innerWidth, height: window.innerHeight };
  });

  useEffect(() => {
    const syncViewport = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    const orientationMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(orientation: landscape)')
        : null;
    orientationMq?.addEventListener('change', syncViewport);

    void requestBrowserLandscape(containerRef.current, { skipFullscreen: true });

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      orientationMq?.removeEventListener('change', syncViewport);
      void releaseBrowserLandscape();
    };
  }, []);

  const isRotatedLandscape = shouldRotatePortraitStage(
    viewportSize.width,
    viewportSize.height
  );
  const stageHeight = isRotatedLandscape ? viewportSize.width : viewportSize.height;
  const isCompactStage = stageHeight <= 460;

  // AniSkip OP / ED / recap intervals
  const [skipIntervals, setSkipIntervals] = useState<AniSkipInterval[]>([]);
  const skippedSegmentsRef = useRef<Set<string>>(new Set());
  const autoSkipEnabledRef = useRef(autoSkipIntro);
  autoSkipEnabledRef.current = autoSkipIntro;
  const subtitlesEnabledRef = useRef(subtitlesEnabled);
  subtitlesEnabledRef.current = subtitlesEnabled;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const [isLoadingStream, setIsLoadingStream] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isInitialLoadPhase, setIsInitialLoadPhase] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const loadProgressRef = useRef(0);
  const bumpLoadProgress = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(100, next));
    if (clamped > loadProgressRef.current) {
      loadProgressRef.current = clamped;
      setLoadProgress(clamped);
    }
  }, []);

  // Refs for GPU-composited timeline updates without setState per timeupdate frame
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const bufferedEndRef = useRef(0);
  const lastUiSyncMsRef = useRef(0);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const bufferFillRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const timeTextRef = useRef<HTMLSpanElement>(null);
  const scrubberContainerRef = useRef<HTMLDivElement>(null);
  const onTimeProgressRef = useRef(onTimeProgress);
  onTimeProgressRef.current = onTimeProgress;

  const syncTimelineDom = useCallback((cur: number, dur: number, bufEnd: number) => {
    const ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
    const bufRatio = dur > 0 ? Math.max(0, Math.min(1, bufEnd / dur)) : 0;
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${ratio.toFixed(5)})`;
    }
    if (bufferFillRef.current) {
      bufferFillRef.current.style.transform = `scaleX(${bufRatio.toFixed(5)})`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${(ratio * 100).toFixed(3)}%, -50%, 0)`;
    }
    if (timeTextRef.current) {
      timeTextRef.current.textContent = `${formatAppleTvClock(cur)} / ${formatAppleTvClock(dur)}`;
    }
    if (scrubberContainerRef.current) {
      scrubberContainerRef.current.setAttribute('aria-valuenow', String(Math.round(cur)));
      scrubberContainerRef.current.setAttribute('aria-valuemax', String(Math.round(dur)));
    }
  }, []);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [localPlaybackRate, setLocalPlaybackRate] = useState<number>(
    () => (typeof playbackSpeed === 'number' && playbackSpeed > 0 ? playbackSpeed : 1)
  );
  const playbackRate =
    typeof playbackSpeed === 'number' && playbackSpeed > 0
      ? playbackSpeed
      : localPlaybackRate;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const [hold2xActive, setHold2xActive] = useState(false);
  const hold2xActiveRef = useRef(false);
  const hold2xTimerRef = useRef<number | null>(null);
  const hold2xOriginRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const suppressNextBackdropClickRef = useRef(false);
  const effectivePlaybackRate = hold2xActive ? 2 : playbackRate;
  const effectivePlaybackRateRef = useRef(effectivePlaybackRate);
  effectivePlaybackRateRef.current = effectivePlaybackRate;
  const [speedToast, setSpeedToast] = useState<string | null>(null);
  const speedToastTimerRef = useRef<number | null>(null);
  const [rewindSpin, setRewindSpin] = useState(0);
  const [forwardSpin, setForwardSpin] = useState(0);
  const [pauseIdleOverlay, setPauseIdleOverlay] = useState(false);
  const pauseIdleOverlayRef = useRef(pauseIdleOverlay);
  pauseIdleOverlayRef.current = pauseIdleOverlay;
  const [pauseIdleResetTick, setPauseIdleResetTick] = useState(0);
  const resetPauseIdleTimer = useCallback(() => {
    setPauseIdleResetTick((n) => n + 1);
  }, []);
  const pauseIdleTimerRef = useRef<number | null>(null);
  const [nextEpDismissed, setNextEpDismissed] = useState(false);
  const nextEpAutoFiredRef = useRef(false);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatioMode>('contain');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLocked, setIsLocked] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [isHoveringControls, setIsHoveringControls] = useState(false);
  const [openMenu, setOpenMenu] = useState<OpenPlayerMenu>(null);
  const [subtitlesDrawerOpen, setSubtitlesDrawerOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsUnavailable, setCommentsUnavailable] = useState(false);
  const [commentsError, setCommentsError] = useState(false);
  const [commentsResult, setCommentsResult] = useState<AnikuraCommentsResult | null>(null);
  const [commentsRetry, setCommentsRetry] = useState(0);
  const commentsTouchStartYRef = useRef<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const [qualityLevels, setQualityLevels] = useState<QualityLevelOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [hlsAudioTracks, setHlsAudioTracks] = useState<PlayerAudioTrackItem[]>([]);
  const [selectedHlsAudio, setSelectedHlsAudio] = useState<number>(0);

  // Video tuning state (persists to Settings when callback provided)
  const [localVideoTuning, setLocalVideoTuning] = useState<VideoTuningSettings>(
    () => videoTuning ?? DEFAULT_VIDEO_TUNING
  );
  const effectiveVideoTuning = videoTuning ?? localVideoTuning;
  const handleVideoTuningChange = useCallback(
    (next: VideoTuningSettings) => {
      setLocalVideoTuning(next);
      onVideoTuningChange?.(next);
    },
    [onVideoTuningChange]
  );

  // Stream / element technical metrics for metadata line & Tech Info overlay
  const [streamMetrics, setStreamMetrics] = useState<StreamVideoMetrics>({});
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);

  // Content advisories: shown 400ms after video.playing, held 5s, persisted once per episode
  const [warningsVisible, setWarningsVisible] = useState(false);
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const advisoriesHandledEpisodeRef = useRef<string | null>(null);
  const advisoryDelayTimerRef = useRef<number | null>(null);
  const warningsTimerRef = useRef<number | null>(null);

  // Single-tap vs double-tap seek gesture state
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const [seekRipple, setSeekRipple] = useState<{
    id: number;
    side: 'left' | 'right';
    delta: number;
  } | null>(null);
  const seekRippleTimerRef = useRef<number | null>(null);

  // Custom HTML5 subtitle state
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [parsedCues, setParsedCues] = useState<SubtitleCue[]>([]);
  const [appearance, setAppearance] = useState<PlayerSubtitleAppearance>(
    () => subtitleAppearance ?? DEFAULT_PLAYER_SUBTITLE_APPEARANCE
  );
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;

  const [hasAppearanceOverride, setHasAppearanceOverride] = useState(false);

  useEffect(() => {
    if (subtitleAppearance) {
      setAppearance(subtitleAppearance);
      appearanceRef.current = subtitleAppearance;
    }
  }, [subtitleAppearance]);

  const updateAppearance = useCallback(
    (patch: Partial<PlayerSubtitleAppearance>) => {
      const next: PlayerSubtitleAppearance = { ...appearanceRef.current, ...patch };
      appearanceRef.current = next;
      setAppearance(next);
      setHasAppearanceOverride(true);
      onSubtitleAppearanceChange?.(next);
    },
    [onSubtitleAppearanceChange]
  );

  const resetAppearance = useCallback(() => {
    const next = { ...DEFAULT_PLAYER_SUBTITLE_APPEARANCE };
    appearanceRef.current = next;
    setAppearance(next);
    setHasAppearanceOverride(false);
    onSubtitleAppearanceChange?.(next);
    onNotifyRef.current?.('Subtitle appearance reset');
  }, [onSubtitleAppearanceChange]);

  const playerTracks = useMemo<PlayerSubtitleTrack[]>(() => {
    const raw = stream?.subtitles ?? [];
    const providerBadge = (stream?.providerName || stream?.providerId || 'WEB')
      .toUpperCase()
      .slice(0, 12);

    return raw
      .filter((tr) => Boolean(tr?.url))
      .map((tr, idx) => {
        const normalizedLanguage = getNormalizedLanguageName(tr.lang || tr.label);
        const resolvedUrl = buildProxiedSubtitleUrl(tr.url, stream?.headers);
        return {
          ...tr,
          id: `${tr.lang}-${idx}-${tr.url}`,
          normalizedLanguage,
          providerBadge,
          trackCode: extractTrackCode(tr, idx),
          resolvedUrl,
        };
      });
  }, [stream]);

  const languageGroups = useMemo(
    () => groupSubtitlesByLanguage(playerTracks),
    [playerTracks]
  );

  // Auto-select default English track when stream resolves
  useEffect(() => {
    if (!subtitlesEnabledRef.current || playerTracks.length === 0) {
      setSelectedSubtitleId(null);
      return;
    }
    const english = playerTracks.find(
      (t) => t.normalizedLanguage === 'English'
    );
    setSelectedSubtitleId((english ?? playerTracks[0]).id);
  }, [playerTracks]);

  // Fetch & parse selected subtitle track into custom HTML5 cues (never native <track>)
  useEffect(() => {
    if (!selectedSubtitleId) {
      setParsedCues([]);
      return;
    }
    const track = playerTracks.find((t) => t.id === selectedSubtitleId);
    if (!track) {
      setParsedCues([]);
      return;
    }

    const controller = new AbortController();
    fetch(track.resolvedUrl, { signal: controller.signal })
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (controller.signal.aborted) return;
        setParsedCues(parseSubtitleCues(text));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setParsedCues([]);
        }
      });

    return () => controller.abort();
  }, [selectedSubtitleId, playerTracks]);

  const effectiveDelaySeconds = hasAppearanceOverride
    ? appearance.delaySeconds
    : subtitleStyle?.delaySeconds ?? appearance.delaySeconds;

  const activeCue = useMemo(
    () => findActiveSubtitleCue(parsedCues, currentTime, effectiveDelaySeconds),
    [parsedCues, currentTime, effectiveDelaySeconds]
  );

  const customSubtitleStyle = useMemo(
    () =>
      hasAppearanceOverride
        ? buildCustomSubtitleStyle(appearance)
        : subtitleStyle
          ? computeSubtitlePreviewStyle(
              subtitleStyle,
              isCompactStage ? 17 : 22
            )
          : buildCustomSubtitleStyle(appearance),
    [hasAppearanceOverride, subtitleStyle, appearance, isCompactStage]
  );

  // Warmup stream providers once
  useEffect(() => {
    warmupStreamProvidersOnce();
  }, []);

  // Keep comments scoped to the active anime/episode without changing playback state.
  useEffect(() => {
    setCommentsResult(null);
    setCommentsError(false);
    setCommentsUnavailable(false);
  }, [malId, anilistId, kitsuId, episodeNumber]);

  useEffect(() => {
    if (!commentsOpen) return;
    const controller = new AbortController();
    let active = true;
    setCommentsLoading(true);
    setCommentsResult(null);
    setCommentsError(false);
    setCommentsUnavailable(false);

    async function loadComments() {
      try {
        const directMalId = Number(malId);
        const resolvedMalId = Number.isSafeInteger(directMalId) && directMalId > 0
          ? directMalId
          : (await resolveAnikuraIds(
              { kitsuId, anilistId, tmdbId },
              controller.signal,
              { require: 'mal' }
            )).malId;
        if (!active || controller.signal.aborted) return;
        if (!resolvedMalId) {
          setCommentsUnavailable(true);
          return;
        }
        const result = await fetchAnikuraComments(resolvedMalId, episodeNumber, {
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) return;
        setCommentsResult(result);
      } catch {
        if (active && !controller.signal.aborted) setCommentsError(true);
      } finally {
        if (active && !controller.signal.aborted) setCommentsLoading(false);
      }
    }

    void loadComments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [commentsOpen, commentsRetry, malId, anilistId, kitsuId, tmdbId, episodeNumber]);

  // Load AniSkip intro / outro / recap timestamps once per episode (avoid refetch on duration churn)
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setSkipIntervals([]);
    skippedSegmentsRef.current = new Set();

    loadSkipTimesForEpisode({
      malId,
      anilistId,
      episode: episodeNumber,
      episodeLength: durationRef.current > 30 ? durationRef.current : undefined,
      signal: controller.signal,
    })
      .then((intervals) => {
        if (cancelled) return;
        setSkipIntervals(intervals);
      })
      .catch(() => {
        // Non-fatal
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [malId, anilistId, episodeNumber]);

  useEffect(() => {
    setSkipFirstAttempt(false);
    initialTimeRef.current = initialTime;
    hasAppliedInitialSeekRef.current = false;
    lastReportedTimeRef.current = -1;
  }, [kitsuId, anilistId, malId, episodeNumber, initialTime]);

  useEffect(() => {
    setSkipFirstAttempt(false);
    const liveTime = videoRef.current?.currentTime ?? 0;
    if (liveTime >= 1) {
      initialTimeRef.current = liveTime;
      hasAppliedInitialSeekRef.current = false;
    }
  }, [audioMode, provider]);

  // 3-second inactivity auto-hide controls
  const showControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (
      shouldAutoHidePlayerControls({
        isPlaying,
        openMenu: subtitlesDrawerOpen ? 'subtitles' : openMenu,
        isScrubbing,
        isHoveringControls,
      })
    ) {
      idleTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, PLAYER_CONTROLS_HIDE_DELAY_MS);
    }
  }, [isPlaying, openMenu, subtitlesDrawerOpen, isScrubbing, isHoveringControls]);

  useEffect(() => {
    showControlsTemporarily();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [showControlsTemporarily]);

  // Resolve stream via backend resolver
  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingStream(true);
    setIsInitialLoadPhase(true);
    loadProgressRef.current = 0;
    setLoadProgress(10);
    loadProgressRef.current = 10;
    setResolutionError(null);
    setStream(null);
    setNativeVideoUrl(undefined);
    setQualityLevels([]);
    setSelectedQuality(-1);
    setHlsAudioTracks([]);
    setStreamMetrics({});
    currentTimeRef.current = 0;
    durationRef.current = 0;
    bufferedEndRef.current = 0;
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    syncTimelineDom(0, 0, 0);
    lastReportedTimeRef.current = -1;
    hasAppliedInitialSeekRef.current = false;
    advisoriesHandledEpisodeRef.current = null;
    if (advisoryDelayTimerRef.current) {
      window.clearTimeout(advisoryDelayTimerRef.current);
      advisoryDelayTimerRef.current = null;
    }
    if (warningsTimerRef.current) {
      window.clearTimeout(warningsTimerRef.current);
      warningsTimerRef.current = null;
    }
    setWarningsVisible(false);
    setPauseIdleOverlay(false);
    setNextEpDismissed(false);
    nextEpAutoFiredRef.current = false;
    bitplayRefreshRef.current = 0;

    resolveStreamClient(
      {
        kitsuId,
        anilistId,
        tmdbId,
        title,
        episode: episodeNumber,
        preferDub: audioMode === 'DUB',
        provider,
        skipFirst: skipFirstAttempt,
      },
      controller.signal
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.ok && isP2PStream(response.stream)) {
          setStream(null);
          setNativeVideoUrl(undefined);
          setResolutionError({
            name: 'StreamResolutionError',
            code: 'P2P_STREAM_UNSUPPORTED',
            message: P2P_STREAM_UNSUPPORTED_MESSAGE,
            attemptedProviders: [response.stream.providerId],
            canRetrySkipFirst: false,
            details: response.stream.infoHash
              ? { infoHash: response.stream.infoHash }
              : {},
          });
          setProviderStatuses(response.stream.providers ?? []);
          onNotifyRef.current?.(P2P_STREAM_UNSUPPORTED_MESSAGE);
          return;
        }
        const isBridgedWebtor =
          response.ok &&
          response.stream.isP2P === false &&
          (response.stream.providerId === 'torrentio' ||
            Boolean(response.stream.webtorResourceId));
        if (
          response.ok &&
          (hasValidStreamUrl(response.stream.m3u8Url, { allowAnyHttp: isBridgedWebtor }) ||
            hasValidStreamUrl(response.stream.videoUrl, { allowAnyHttp: isBridgedWebtor }))
        ) {
          setStream(response.stream);
          bumpLoadProgress(35);
          setProviderStatuses(response.stream.providers ?? []);
        } else if (response.ok) {
          setResolutionError({
            name: 'StreamResolutionError',
            code: 'NO_HLS_STREAM',
            message: STREAM_PROVIDERS_DOWN_MESSAGE,
            attemptedProviders: [response.stream.providerId],
            canRetrySkipFirst: false,
            details: {},
          });
          setProviderStatuses(response.stream.providers ?? []);
        } else {
          if (provider !== 'auto' && !skipFirstAttempt) {
            setProviderStatuses(response.providers);
            onNotifyRef.current?.(`${response.error.message} · switching to Auto…`);
            onProviderChange?.('auto');
            return;
          }
          setResolutionError(response.error);
          setProviderStatuses(response.providers);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResolutionError({
            name: 'StreamResolutionError',
            code: 'UPSTREAM_ERROR',
            message: 'Stream unavailable — try another source',
            attemptedProviders: [],
            canRetrySkipFirst: !skipFirstAttempt,
            details: {},
          });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingStream(false);
        }
      });

    return () => controller.abort();
  }, [
    kitsuId,
    anilistId,
    tmdbId,
    title,
    episodeNumber,
    audioMode,
    provider,
    skipFirstAttempt,
    retryNonce,
  ]);

  // Attach native <video> or HLS.js
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream || isP2PStream(stream)) {
      setNativeVideoUrl(undefined);
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    let cancelled = false;
    const initializePlayback = async () => {
      const canPlayNativeHls = Boolean(
        video.canPlayType('application/vnd.apple.mpegurl') ||
          video.canPlayType('application/x-mpegURL')
      );
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const isSafari =
        /safari/i.test(ua) &&
        !/chrome|crios|chromium|edg|android|firefox|fxios/i.test(ua);
      const HlsModule =
        !isHlsStream(stream) || (canPlayNativeHls && isSafari)
          ? null
          : (await import('hls.js')).default;
      if (cancelled) return;

      const plan = choosePlaybackPlan(stream, {
        canPlayNativeHls,
        hlsJsSupported: HlsModule?.isSupported() ?? false,
        isSafari,
      });

      if (stream.providerId === 'acuanime') {
        video.crossOrigin = 'anonymous';
      } else {
        video.removeAttribute('crossorigin');
      }

      const localProxyFlag = stream.useLocalProxy !== false;

      if (plan.mode === 'hlsjs' && HlsModule) {
        const HlsCtor = HlsModule;
        setNativeVideoUrl(undefined);
        let networkRetryCount = 0;
        const hls = new HlsCtor({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 60,
          xhrSetup: (xhr, url) => {
            if (
              localProxyFlag &&
              stream.headers &&
              !url.startsWith('/api/stream/') &&
              !url.startsWith('/api/proxy')
            ) {
              for (const [key, value] of Object.entries(stream.headers)) {
                if (!FORBIDDEN_XHR_HEADERS.has(key.toLowerCase()) && value) {
                  xhr.setRequestHeader(key, value);
                }
              }
            }
          },
        });
        // Disable built-in HLS caption renderer — custom HTML renderer handles subtitles
        hls.subtitleDisplay = false;
        hlsRef.current = hls;

        hls.on(HlsCtor.Events.MANIFEST_PARSED, (_evt, data) => {
          networkRetryCount = 0;
          const levels: QualityLevelOption[] = data.levels
            .map((lvl, idx) => ({
              index: idx,
              label: lvl.height ? `${lvl.height}p` : `Tier ${idx + 1}`,
            }))
            .sort((a, b) => parseInt(b.label, 10) - parseInt(a.label, 10));
          setQualityLevels(levels);
          setSelectedQuality(-1);

          const bestLevel = data.levels[0];
          if (bestLevel) {
            setStreamMetrics((prev) => ({
              ...prev,
              width: bestLevel.width || prev.width,
              height: bestLevel.height || prev.height,
              bitrateBps: bestLevel.bitrate || prev.bitrateBps,
              videoCodec: bestLevel.videoCodec || prev.videoCodec,
              audioCodec: bestLevel.audioCodec || prev.audioCodec,
              frameRate: bestLevel.frameRate || prev.frameRate,
            }));
          }

          bumpLoadProgress(52);
          if (hls.audioTracks?.length > 0) {
            setHlsAudioTracks(
              hls.audioTracks.map((t, idx) => ({
                index: idx,
                label: t.name || t.lang || `Audio ${idx + 1}`,
                language: t.lang
                  ? getNormalizedLanguageName(t.lang)
                  : undefined,
              }))
            );
            setSelectedHlsAudio(hls.audioTrack);
          }

          const targetStart = initialTimeRef.current;
          if (!hasAppliedInitialSeekRef.current && targetStart >= 1) {
            const dur =
              Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
            if (dur === 0 || targetStart < dur - 2) {
              hasAppliedInitialSeekRef.current = true;
              try {
                video.currentTime = targetStart;
                currentTimeRef.current = targetStart;
                setCurrentTime(targetStart);
              } catch {
                hasAppliedInitialSeekRef.current = false;
              }
            }
          }

          video.play().catch(() => {
            setIsPlaying(false);
          });
        });

        hls.on(HlsCtor.Events.ERROR, (_evt, data) => {
          if (!data.fatal) return;

          const httpStatus = data.response?.code;
          if (
            httpStatus === 415 ||
            data.details === HlsCtor.ErrorDetails.MANIFEST_PARSING_ERROR
          ) {
            hls.destroy();
            hlsRef.current = null;
            setNativeVideoUrl(plan.fallbackSrc ?? plan.src);
            return;
          }

          if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR && networkRetryCount < 2) {
            networkRetryCount += 1;
            hls.startLoad();
          } else if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            hls.destroy();
            hlsRef.current = null;
            if (plan.fallbackSrc && canPlayNativeHls && isSafari) {
              setNativeVideoUrl(plan.fallbackSrc);
              return;
            }
            if (provider === 'auto' && !skipFirstAttempt) {
              setSkipFirstAttempt(true);
              return;
            }
            setResolutionError({
              name: 'StreamResolutionError',
              code: 'UPSTREAM_ERROR',
              message: `${stream.providerName} stream interrupted — try another source.`,
              attemptedProviders: [stream.providerId],
              canRetrySkipFirst: provider === 'auto' && !skipFirstAttempt,
              details: {},
            });
          }
        });

        hls.loadSource(plan.src);
        hls.attachMedia(video);
      } else {
        setNativeVideoUrl(plan.src);
      }
    };

    void initializePlayback().catch((error: unknown) => {
      if (cancelled) return;
      setResolutionError({
        name: 'StreamResolutionError',
        code: 'UPSTREAM_ERROR',
        message:
          error instanceof Error ? error.message : 'Could not initialize video playback.',
        attemptedProviders: [stream.providerId],
        canRetrySkipFirst: false,
        details: {},
      });
      setIsLoadingStream(false);
    });

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [stream, provider, skipFirstAttempt]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !nativeVideoUrl) return;
    video.play().catch(() => {
      setIsPlaying(false);
    });
  }, [nativeVideoUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = effectivePlaybackRate;
  }, [effectivePlaybackRate]);

  // Fullscreen sync
  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs as EventListener);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs as EventListener);
    };
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    if (video.paused || video.ended) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    showControlsTemporarily();
  }, [showControlsTemporarily, stream]);

  const seekToTime = useCallback(
    (targetSeconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const cap = durationRef.current || video.duration || 0;
      const clamped = clampSeekSeconds(targetSeconds, cap);
      // Mark any skip segment the user manually seeks past so the Skip pill won't reappear
      for (const seg of skipIntervals) {
        if (clamped >= seg.end - 1) {
          skippedSegmentsRef.current.add(`${seg.type}:${seg.start}:${seg.end}`);
        }
      }
      if (stream?.intro && clamped >= stream.intro.end - 1) {
        skippedSegmentsRef.current.add(
          `provider-intro:${stream.intro.start}:${stream.intro.end}`
        );
      }
      video.currentTime = clamped;
      currentTimeRef.current = clamped;
      syncTimelineDom(clamped, cap, bufferedEndRef.current);
      setCurrentTime(clamped);
      setPauseIdleOverlay(false);
      resetPauseIdleTimer();
      showControlsTemporarily();
    },
    [skipIntervals, stream?.intro, syncTimelineDom, showControlsTemporarily, resetPauseIdleTimer]
  );

  const seekRelative = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      const base = video ? video.currentTime : currentTimeRef.current;
      if (delta < 0) setRewindSpin((n) => n + 1);
      else if (delta > 0) setForwardSpin((n) => n + 1);
      seekToTime(base + delta);
    },
    [seekToTime]
  );

  const applyPlaybackSpeed = useCallback(
    (spd: number) => {
      setLocalPlaybackRate(spd);
      onPlaybackSpeedChange?.(spd);
      setSpeedToast(`${spd}x`);
      if (speedToastTimerRef.current) window.clearTimeout(speedToastTimerRef.current);
      speedToastTimerRef.current = window.setTimeout(() => setSpeedToast(null), 1600);
      setOpenMenu(null);
    },
    [onPlaybackSpeedChange]
  );

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
    };
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      await releaseBrowserLandscape();
    } else {
      await requestBrowserLandscape(el);
    }
    showControlsTemporarily();
  }, [showControlsTemporarily]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLocked) {
        if (e.key === 'Escape') {
          setIsLocked(false);
          showControlsTemporarily();
        }
        return;
      }
      resetPauseIdleTimer();
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekRelative(seekStepSeconds);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekRelative(-seekStepSeconds);
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setSubtitlesDrawerOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === 'Escape') {
        if (commentsOpen) {
          setCommentsOpen(false);
        } else if (subtitlesDrawerOpen) {
          setSubtitlesDrawerOpen(false);
        } else if (openMenu) {
          setOpenMenu(null);
        } else {
          onBack?.();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isLocked,
    togglePlay,
    seekRelative,
    seekStepSeconds,
    toggleFullscreen,
    commentsOpen,
    subtitlesDrawerOpen,
    openMenu,
    onBack,
    showControlsTemporarily,
  ]);

  const computePercentFromPointer = (
    el: HTMLDivElement | null,
    clientX: number,
    clientY: number
  ): number => {
    if (!el) return 0;
    return computeRotatedScrubPercent({
      clientX,
      clientY,
      rect: el.getBoundingClientRect(),
      isRotatedLandscape,
    });
  };

  const handleScrubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setPauseIdleOverlay(false);
    setControlsVisible(true);
    resetPauseIdleTimer();
    setIsScrubbing(true);
    const pct = computePercentFromPointer(scrubberRef.current, e.clientX, e.clientY);
    if (duration > 0) {
      seekToTime(pct * duration);
    }
  };

  const handleScrubPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pct = computePercentFromPointer(scrubberRef.current, e.clientX, e.clientY);
    setHoverPercent(pct);
    if (isScrubbing && duration > 0) {
      seekToTime(pct * duration);
    }
  };

  const handleScrubPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsScrubbing(false);
  };

  const handleQualityChange = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    setOpenMenu(null);
  };

  const handleAudioTrackChange = (trackIdx: number) => {
    setSelectedHlsAudio(trackIdx);
    if (hlsRef.current) {
      hlsRef.current.audioTrack = trackIdx;
    } else if (videoRef.current) {
      const nativeTracks = (
        videoRef.current as HTMLVideoElement & {
          audioTracks?: ArrayLike<{ enabled?: boolean }>;
        }
      ).audioTracks;
      if (nativeTracks) {
        for (let i = 0; i < nativeTracks.length; i += 1) {
          nativeTracks[i].enabled = i === trackIdx;
        }
      }
    }
    setOpenMenu(null);
  };

  const handleTryAnotherSource = () => {
    setResolutionError(null);
    setOpenMenu(null);
    if (provider === 'auto' && !skipFirstAttempt) {
      setSkipFirstAttempt(true);
      onNotify?.('Trying next stream mirror…');
      return;
    }
    const order = STREAM_PROVIDER_OPTIONS.map((o) => o.id);
    const nextIdx = (order.indexOf(provider) + 1) % order.length;
    const nextProv = order[nextIdx];
    const nextLabel =
      STREAM_PROVIDER_OPTIONS.find((o) => o.id === nextProv)?.label ?? nextProv;
    onNotify?.(`Switching source to ${nextLabel}…`);
    onProviderChange?.(nextProv);
    setRetryNonce((n) => n + 1);
  };

  const selectManualProvider = (targetId: StreamProviderId) => {
    setOpenMenu(null);
    if (targetId === provider) {
      setSkipFirstAttempt(false);
      setRetryNonce((n) => n + 1);
    } else {
      onProviderChange?.(targetId);
    }
  };

  const handleCastAction = async () => {
    const video = videoRef.current as HTMLVideoElement & {
      remote?: { prompt?: () => Promise<void> };
      webkitShowPlaybackTargetPicker?: () => void;
    };
    if (video?.webkitShowPlaybackTargetPicker) {
      video.webkitShowPlaybackTargetPicker();
      return;
    }
    if (video?.remote?.prompt) {
      try {
        await video.remote.prompt();
        return;
      } catch {
        // Fallback to output menu
      }
    }
    setOpenMenu((prev) => (prev === 'cast' ? null : 'cast'));
  };

  const handleBackdropPointerClick = (
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    if (suppressNextBackdropClickRef.current) {
      suppressNextBackdropClickRef.current = false;
      return;
    }
    if (isLocked) return;
    resetPauseIdleTimer();
    if (subtitlesDrawerOpen) {
      setSubtitlesDrawerOpen(false);
      return;
    }
    if (openMenu) {
      setOpenMenu(null);
      return;
    }

    const wasPauseIdleVisible = pauseIdleOverlayRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = isRotatedLandscape ? e.clientY - rect.top : e.clientX - rect.left;
    const width = isRotatedLandscape ? rect.height : rect.width;
    const side: 'left' | 'right' = clickX < width / 2 ? 'left' : 'right';
    const now = Date.now();
    const lastTap = lastTapRef.current;

    if (lastTap && now - lastTap.time < 260 && lastTap.side === side) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = null;
      if (wasPauseIdleVisible) {
        setPauseIdleOverlay(false);
        setControlsVisible(true);
      }
      const delta = side === 'left' ? -seekStepSeconds : seekStepSeconds;
      seekRelative(delta);
      setSeekRipple({ id: now, side, delta });
      if (seekRippleTimerRef.current) window.clearTimeout(seekRippleTimerRef.current);
      seekRippleTimerRef.current = window.setTimeout(() => setSeekRipple(null), 650);
      return;
    }

    lastTapRef.current = { time: now, side };
    if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      if (pauseIdleOverlayRef.current) {
        setPauseIdleOverlay(false);
        setControlsVisible(true);
        resetPauseIdleTimer();
        if (idleTimerRef.current) {
          window.clearTimeout(idleTimerRef.current);
          idleTimerRef.current = null;
        }
        return;
      }
      setControlsVisible((prev) => {
        const next = !prev;
        if (idleTimerRef.current) {
          window.clearTimeout(idleTimerRef.current);
          idleTimerRef.current = null;
        }
        if (
          next &&
          shouldAutoHidePlayerControls({
            isPlaying,
            openMenu: subtitlesDrawerOpen ? 'subtitles' : openMenu,
            isScrubbing,
            isHoveringControls,
          })
        ) {
          idleTimerRef.current = window.setTimeout(() => {
            setControlsVisible(false);
          }, PLAYER_CONTROLS_HIDE_DELAY_MS);
        }
        return next;
      });
    }, 220);
  };

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (seekRippleTimerRef.current) window.clearTimeout(seekRippleTimerRef.current);
      if (advisoryDelayTimerRef.current) window.clearTimeout(advisoryDelayTimerRef.current);
      if (warningsTimerRef.current) window.clearTimeout(warningsTimerRef.current);
      if (speedToastTimerRef.current) window.clearTimeout(speedToastTimerRef.current);
      if (pauseIdleTimerRef.current) window.clearTimeout(pauseIdleTimerRef.current);
      if (hold2xTimerRef.current) window.clearTimeout(hold2xTimerRef.current);
      // Flush final playback progress on unmount / close
      const finalTime = videoRef.current?.currentTime ?? currentTimeRef.current;
      const finalDur =
        (videoRef.current && Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0
          ? videoRef.current.duration
          : durationRef.current);
      if (finalTime >= 0.5 && finalDur > 0 && Math.abs(finalTime - lastReportedTimeRef.current) >= 1) {
        onTimeProgressRef.current?.(
          Math.min(100, Math.round((finalTime / finalDur) * 100)),
          finalTime,
          finalDur
        );
      }
    };
  }, []);

  const getAdvisorySeenKeys = useCallback(() => {
    const keys: string[] = [];
    if (kitsuId !== undefined && Number.isFinite(kitsuId) && kitsuId > 0) {
      keys.push(`advisories_seen_${kitsuId}_s${seasonNumber}_e${episodeNumber}`);
    }
    if (anilistId !== undefined && String(anilistId).trim()) {
      keys.push(`advisories_seen_anilist_${String(anilistId).trim()}_s${seasonNumber}_e${episodeNumber}`);
    }
    if (keys.length === 0) {
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'unknown';
      keys.push(`advisories_seen_${slug}_s${seasonNumber}_e${episodeNumber}`);
    }
    return keys;
  }, [kitsuId, anilistId, seasonNumber, episodeNumber, title]);

  const episodeAdvisoryToken = `${anilistId ?? kitsuId ?? title}:s${seasonNumber}:e${episodeNumber}`;

  useEffect(() => {
    advisoriesHandledEpisodeRef.current = null;
    if (advisoryDelayTimerRef.current) {
      window.clearTimeout(advisoryDelayTimerRef.current);
      advisoryDelayTimerRef.current = null;
    }
    if (warningsTimerRef.current) {
      window.clearTimeout(warningsTimerRef.current);
      warningsTimerRef.current = null;
    }
    setWarningsVisible(false);
  }, [episodeAdvisoryToken]);

  // If kitsuId finishes resolving after advisories already displayed, sync its seen key too
  useEffect(() => {
    if (!kitsuId || !warningsVisible) return;
    try {
      window.localStorage.setItem(
        `advisories_seen_${kitsuId}_s${seasonNumber}_e${episodeNumber}`,
        '1'
      );
    } catch {
      // ignore storage errors
    }
  }, [kitsuId, seasonNumber, episodeNumber, warningsVisible]);

  useEffect(() => {
    setHasStartedPlayback(false);
  }, [anilistId, seasonNumber, episodeNumber]);

  // Mark playback started for pause-screen eligibility when playing begins
  useEffect(() => {
    if (isPlaying) {
      setHasStartedPlayback(true);
    }
  }, [isPlaying]);

  const triggerAdvisoriesOnVideoPlaying = useCallback(() => {
    if (advisoriesHandledEpisodeRef.current === episodeAdvisoryToken) return;
    advisoriesHandledEpisodeRef.current = episodeAdvisoryToken;

    const seenKeys = getAdvisorySeenKeys();
    try {
      if (seenKeys.some((k) => window.localStorage.getItem(k) === '1')) {
        return;
      }
    } catch {
      // ignore localStorage read errors
    }

    if (advisoryDelayTimerRef.current) window.clearTimeout(advisoryDelayTimerRef.current);
    advisoryDelayTimerRef.current = window.setTimeout(() => {
      advisoryDelayTimerRef.current = null;
      const keysNow = getAdvisorySeenKeys();
      try {
        if (keysNow.some((k) => window.localStorage.getItem(k) === '1')) {
          return;
        }
        for (const k of keysNow) {
          window.localStorage.setItem(k, '1');
        }
      } catch {
        // ignore storage write errors
      }
      setWarningsVisible(true);
      if (warningsTimerRef.current) window.clearTimeout(warningsTimerRef.current);
      warningsTimerRef.current = window.setTimeout(() => {
        warningsTimerRef.current = null;
        setWarningsVisible(false);
      }, CONTENT_ADVISORY_DISPLAY_MS);
    }, CONTENT_ADVISORY_DELAY_MS);
  }, [episodeAdvisoryToken, getAdvisorySeenKeys]);

  const activeSkip = useMemo(() => {
    if (duration <= 0) return null;
    return findActiveSkip(skipIntervals, currentTime, skippedSegmentsRef.current);
  }, [skipIntervals, currentTime, duration]);

  const showProviderIntroSkip =
    !activeSkip &&
    Boolean(stream?.intro) &&
    currentTime >= stream!.intro!.start &&
    currentTime <= stream!.intro!.end - 1 &&
    !skippedSegmentsRef.current.has(
      `provider-intro:${stream!.intro!.start}:${stream!.intro!.end}`
    );

  // Skip Intro / Outro button only shows when auto-skip is disabled
  const showSkipButton =
    !autoSkipIntro && (Boolean(activeSkip) || showProviderIntroSkip);
  const skipTargetStart = activeSkip ? activeSkip.start : stream?.intro?.start ?? 0;
  const skipTargetEnd = activeSkip ? activeSkip.end : stream?.intro?.end ?? 0;
  const skipDuration = Math.max(0.1, skipTargetEnd - skipTargetStart);
  const skipCountdownRatio = Math.max(
    0,
    Math.min(1, (skipTargetEnd - currentTime) / skipDuration)
  );
  const skipButtonLabel = activeSkip
    ? labelForSkipType(activeSkip.type)
    : 'Skip Intro';

  // Next Episode card near episode end (hidden on movies!)
  const remainingSeconds = duration > 0 ? Math.max(0, duration - currentTime) : Number.POSITIVE_INFINITY;
  const resolvedNextEpisodeInfo = useMemo(() => {
    if (isMovie || !onNextEpisode) return null;
    if (nextEpisodeInfo) return nextEpisodeInfo;
    const candidate = episodes.find((ep) => ep.number > episodeNumber);
    if (candidate) {
      return {
        episodeNumber: candidate.number,
        title: candidate.title || `Episode ${candidate.number}`,
        imageUrl: candidate.imageUrl,
      };
    }
    return {
      episodeNumber: episodeNumber + 1,
      title: nextEpisodeLabel || `Episode ${episodeNumber + 1}`,
      imageUrl: undefined,
    };
  }, [isMovie, onNextEpisode, nextEpisodeInfo, episodes, episodeNumber, nextEpisodeLabel]);

  const showNextEpisodeCard =
    Boolean(resolvedNextEpisodeInfo) &&
    !nextEpDismissed &&
    duration > 60 &&
    remainingSeconds <= NEXT_EPISODE_TRIGGER_SECONDS &&
    !isLocked;

  const nextEpisodeCountdownProgress = Math.max(
    0,
    Math.min(1, remainingSeconds / NEXT_EPISODE_COUNTDOWN_SECONDS)
  );

  // Strictly honest content advisories: override (with levels) -> whitelisted tags (no levels) -> age rating -> "Not yet rated"
  const resolvedAdvisories = useMemo(
    () =>
      resolveContentAdvisoryDisplay({
        kitsuId,
        anilistId,
        malId,
        overrides: CONTENT_ADVISORY_OVERRIDES,
        advisories: contentAdvisories,
        ageRating,
      }),
    [kitsuId, anilistId, malId, contentAdvisories, ageRating]
  );

  const selectedAudioItem = useMemo(
    () => hlsAudioTracks.find((t) => t.index === selectedHlsAudio),
    [hlsAudioTracks, selectedHlsAudio]
  );

  const effectiveMetrics = useMemo<StreamVideoMetrics>(
    () => ({
      ...streamMetrics,
      audioLanguage:
        streamMetrics.audioLanguage ??
        selectedAudioItem?.language ??
        (audioMode === 'DUB' ? 'English' : 'Japanese'),
    }),
    [streamMetrics, selectedAudioItem, audioMode]
  );

  const technicalBadges = useMemo(
    () =>
      buildPlayerMetadataBadges({
        metrics: effectiveMetrics,
        fallbackBadges: badges,
        networkOrGroup: stream?.providerName,
      }),
    [effectiveMetrics, badges, stream?.providerName]
  );

  const techInfoData = useMemo(
    () =>
      buildTechnicalInfoData({
        title,
        releaseYear,
        seasonNumber,
        episodeNumber,
        stream,
        metrics: effectiveMetrics,
      }),
    [title, releaseYear, seasonNumber, episodeNumber, stream, effectiveMetrics]
  );

  const resolvedEpisodeTitle = useMemo(() => {
    if (episodeTitle) return episodeTitle;
    const match = episodes.find((ep) => ep.number === episodeNumber);
    if (match?.title) return match.title;
    return episodeLabel || `Episode ${episodeNumber}`;
  }, [episodeTitle, episodes, episodeNumber, episodeLabel]);

  const resolvedEpisodeDescription = useMemo(() => {
    if (episodeDescription) return episodeDescription;
    return episodes.find((ep) => ep.number === episodeNumber)?.description;
  }, [episodeDescription, episodes, episodeNumber]);

  const yearRangeLabel = formatReleaseYearRange(releaseYear);

  const videoAspectClass = useMemo(() => {
    switch (aspectRatio) {
      case 'cover':
        return 'h-full w-full object-cover';
      case 'fill':
        return 'h-full w-full object-fill';
      case '16:9':
        return 'aspect-video w-full max-h-full object-cover';
      case 'contain':
      default:
        return 'h-full w-full object-contain';
    }
  }, [aspectRatio]);

  const videoTuningFilter = useMemo(
    () => computeVideoTuningFilter(effectiveVideoTuning),
    [effectiveVideoTuning]
  );

  const activeSidePanelOpen =
    openMenu === 'episodes' ||
    openMenu === 'audio' ||
    openMenu === 'video-tuning' ||
    subtitlesDrawerOpen ||
    commentsOpen;

  const hudVisible = controlsVisible && !isLocked && !activeSidePanelOpen && !pauseIdleOverlay;
  const isBufferingOverlayVisible =
    (isLoadingStream || isBuffering) && !resolutionError;
  const hideDesktopCursor =
    !hudVisible &&
    isPlaying &&
    !activeSidePanelOpen &&
    !isLocked &&
    !isBufferingOverlayVisible &&
    !resolutionError;

  const canHold2xNow = shouldEngageHold2x({
    isPlaying,
    isLocked,
    activeSidePanelOpen,
    subtitlesDrawerOpen,
    openMenu,
    isScrubbing,
    isBufferingOverlayVisible,
    hasResolutionError: Boolean(resolutionError),
    currentPlaybackRate: playbackRate,
  });

  const cancelHold2x = useCallback(() => {
    if (hold2xTimerRef.current) {
      window.clearTimeout(hold2xTimerRef.current);
      hold2xTimerRef.current = null;
    }
    hold2xOriginRef.current = null;
    if (hold2xActiveRef.current) {
      hold2xActiveRef.current = false;
      setHold2xActive(false);
      if (videoRef.current) {
        videoRef.current.playbackRate = playbackRateRef.current;
      }
      window.setTimeout(() => {
        suppressNextBackdropClickRef.current = false;
      }, 150);
    }
  }, []);

  useEffect(() => {
    if (!canHold2xNow) {
      cancelHold2x();
    }
  }, [canHold2xNow, cancelHold2x]);

  useEffect(() => {
    const onGlobalRelease = () => {
      if (hold2xOriginRef.current || hold2xActiveRef.current) {
        cancelHold2x();
      }
    };
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    window.addEventListener('blur', onGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
      window.removeEventListener('blur', onGlobalRelease);
    };
  }, [cancelHold2x]);

  // Paused-idle screen (10s paused with zero input → dim + shared "You're watching" overlay)
  useEffect(() => {
    if (pauseIdleTimerRef.current) {
      window.clearTimeout(pauseIdleTimerRef.current);
      pauseIdleTimerRef.current = null;
    }
    const eligible = shouldShowPauseIdleOverlay({
      isPlaying,
      hasStartedPlayback,
      isBufferingOverlayVisible,
      hasResolutionError: Boolean(resolutionError),
      activeSidePanelOpen,
      isLocked,
      isScrubbing,
      openMenu,
    });

    if (!eligible) {
      setPauseIdleOverlay(false);
      return;
    }

    pauseIdleTimerRef.current = window.setTimeout(() => {
      pauseIdleTimerRef.current = null;
      setPauseIdleOverlay(true);
    }, PAUSE_IDLE_OVERLAY_DELAY_MS);

    return () => {
      if (pauseIdleTimerRef.current) {
        window.clearTimeout(pauseIdleTimerRef.current);
        pauseIdleTimerRef.current = null;
      }
    };
  }, [
    isPlaying,
    hasStartedPlayback,
    isBufferingOverlayVisible,
    resolutionError,
    activeSidePanelOpen,
    isLocked,
    isScrubbing,
    openMenu,
    pauseIdleResetTick,
  ]);

  const subtitleBottomPx =
    (subtitleStyle?.heightOffset ?? appearance.bottomOffsetPx) +
    (hudVisible ? (isCompactStage ? 132 : 206) : isCompactStage ? 26 : 42);

  return (
    <div
      ref={containerRef}
      aria-label={`Video Player: ${title}${isMovie ? '' : ` Episode ${episodeNumber}`}`}
      className={`player-dark-scope player-no-callout group fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden bg-black text-white select-none ${
        hideDesktopCursor ? 'cursor-none' : ''
      } ${className}`}
    >
      {/* Automatic Landscape Stage (native landscape on horizontal screens, 90deg CSS landscape on portrait phones) */}
      <div
        data-testid="player-landscape-stage"
        data-landscape-mode={isRotatedLandscape ? 'rotated' : 'native'}
        onPointerMove={() => {
          if (!isLocked && !hold2xActiveRef.current) showControlsTemporarily();
        }}
        onPointerDown={() => {
          if (!isLocked) {
            resetPauseIdleTimer();
            if (controlsVisible) {
              showControlsTemporarily();
            }
          }
        }}
        onWheel={() => {
          if (!isLocked) resetPauseIdleTimer();
        }}
        onMouseLeave={() => {
          if (
            shouldAutoHidePlayerControls({
              isPlaying,
              openMenu: subtitlesDrawerOpen ? 'subtitles' : openMenu,
              isScrubbing,
              isHoveringControls: false,
            })
          ) {
            setControlsVisible(false);
          }
        }}
        className={
          isRotatedLandscape
            ? 'fixed top-1/2 left-1/2 h-[100vw] w-[100dvh] -translate-x-1/2 -translate-y-1/2 rotate-90 overflow-hidden bg-black'
            : 'relative h-full w-full overflow-hidden bg-black'
        }
      >
        {/* 1. Custom HTML5 Video Surface (native controls & tracks disabled; hold >=500ms for 2x) */}
        <div
          data-testid="player-video-surface"
          onClick={handleBackdropPointerClick}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (!canHold2xNow) return;
            hold2xOriginRef.current = {
              pointerId: e.pointerId,
              x: e.clientX,
              y: e.clientY,
            };
            if (hold2xTimerRef.current) window.clearTimeout(hold2xTimerRef.current);
            const activePointerId = e.pointerId;
            hold2xTimerRef.current = window.setTimeout(() => {
              hold2xTimerRef.current = null;
              if (!hold2xOriginRef.current || hold2xOriginRef.current.pointerId !== activePointerId) {
                return;
              }
              hold2xActiveRef.current = true;
              suppressNextBackdropClickRef.current = true;
              setHold2xActive(true);
              if (videoRef.current) {
                videoRef.current.playbackRate = 2;
              }
            }, HOLD_2X_THRESHOLD_MS);
          }}
          onPointerMove={(e) => {
            const origin = hold2xOriginRef.current;
            if (!origin || origin.pointerId !== e.pointerId || hold2xActiveRef.current) return;
            if (didPointerExceedHoldSlop(origin.x, origin.y, e.clientX, e.clientY)) {
              cancelHold2x();
            }
          }}
          onPointerUp={(e) => {
            if (hold2xOriginRef.current?.pointerId === e.pointerId) {
              cancelHold2x();
            }
          }}
          onPointerCancel={(e) => {
            if (hold2xOriginRef.current?.pointerId === e.pointerId) {
              cancelHold2x();
            }
          }}
          className="player-no-callout relative z-10 flex h-full w-full items-center justify-center bg-black"
        >
          <VideoPlayer
            ref={videoRef}
            videoUrl={nativeVideoUrl}
            crossOrigin={stream?.providerId === 'acuanime' ? 'anonymous' : undefined}
            poster={posterUrl}
            playsInline
            style={videoTuningFilter ? { filter: videoTuningFilter } : undefined}
            onPlay={(e) => {
              setIsPlaying(true);
              setHasStartedPlayback(true);
              setIsBuffering(false);
              setPauseIdleOverlay(false);
              e.currentTarget.playbackRate = effectivePlaybackRateRef.current;
            }}
            onPause={(e) => {
              setIsPlaying(false);
              const vid = e.currentTarget;
              if (vid.currentTime >= 0.5) {
                const validDur =
                  Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
                const pct =
                  validDur > 0 ? Math.round((vid.currentTime / validDur) * 100) : 0;
                lastReportedTimeRef.current = vid.currentTime;
                onTimeProgress?.(pct, vid.currentTime, validDur);
              }
            }}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={(e) => {
              bumpLoadProgress(100);
              setIsInitialLoadPhase(false);
              setIsBuffering(false);
              setIsPlaying(true);
              setHasStartedPlayback(true);
              setPauseIdleOverlay(false);
              e.currentTarget.playbackRate = effectivePlaybackRateRef.current;
              triggerAdvisoriesOnVideoPlaying();
            }}
            onCanPlay={() => {
              bumpLoadProgress(100);
              setIsInitialLoadPhase(false);
              setIsBuffering(false);
            }}
            onProgress={(e) => {
              const vid = e.currentTarget;
              if (vid.buffered.length > 0) {
                const bufEnd = vid.buffered.end(vid.buffered.length - 1);
                bufferedEndRef.current = bufEnd;
                const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : durationRef.current;
                syncTimelineDom(currentTimeRef.current, dur, bufEnd);
                if (isInitialLoadPhase && dur > 0) {
                  // Ease monotonic loading bar cleanly between 66 and 89 based on real buffer
                  const bufferedPctLoad = Math.min(23, (bufEnd / Math.min(dur, 18)) * 23);
                  bumpLoadProgress(66 + bufferedPctLoad);
                }
              }
            }}
            onLoadedMetadata={(e) => {
              bumpLoadProgress(66);
              const vid = e.currentTarget;
              vid.playbackRate = effectivePlaybackRateRef.current;
              const validDur =
                Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
              if (validDur > 0) {
                durationRef.current = validDur;
                setDuration(validDur);
              }

              if (vid.videoWidth > 0 && vid.videoHeight > 0) {
                setStreamMetrics((prev) => ({
                  ...prev,
                  width: vid.videoWidth,
                  height: vid.videoHeight,
                }));
              }

              // Detect native Safari/WebKit audioTracks when hls.js is not driving tracks
              const nativeTracks = (
                vid as HTMLVideoElement & {
                  audioTracks?: ArrayLike<{ label?: string; language?: string; enabled?: boolean }>;
                }
              ).audioTracks;
              if (!hlsRef.current && nativeTracks && nativeTracks.length > 0) {
                const mapped: PlayerAudioTrackItem[] = [];
                let enabledIdx = 0;
                for (let i = 0; i < nativeTracks.length; i += 1) {
                  const t = nativeTracks[i];
                  if (t.enabled) enabledIdx = i;
                  mapped.push({
                    index: i,
                    label: t.label || t.language || `Audio ${i + 1}`,
                    language: t.language
                      ? getNormalizedLanguageName(t.language)
                      : undefined,
                  });
                }
                setHlsAudioTracks(mapped);
                setSelectedHlsAudio(enabledIdx);
              }

              const targetStart = initialTimeRef.current;
              if (!hasAppliedInitialSeekRef.current && targetStart >= 1) {
                if (validDur === 0 || targetStart < validDur - 2) {
                  hasAppliedInitialSeekRef.current = true;
                  try {
                    vid.currentTime = targetStart;
                    currentTimeRef.current = targetStart;
                    syncTimelineDom(targetStart, validDur, bufferedEndRef.current);
                    setCurrentTime(targetStart);
                  } catch {
                    hasAppliedInitialSeekRef.current = false;
                  }
                }
              }
            }}
            onTimeUpdate={(e) => {
              const vid = e.currentTarget;
              const cur = vid.currentTime;
              const dur =
                Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
              currentTimeRef.current = cur;
              if (dur > 0) durationRef.current = dur;

              let bufEnd = bufferedEndRef.current;
              if (vid.buffered.length > 0) {
                bufEnd = vid.buffered.end(vid.buffered.length - 1);
                bufferedEndRef.current = bufEnd;
              }

              // Update progress bar & timestamp directly via refs (zero React re-renders per frame)
              syncTimelineDom(cur, dur, bufEnd);

              // Throttle React state sync to ~4 Hz for subtitle cues / skip pill / next-ep card
              const nowMs = performance.now();
              if (nowMs - lastUiSyncMsRef.current >= 250) {
                lastUiSyncMsRef.current = nowMs;
                setCurrentTime(cur);
                if (dur > 0 && dur !== duration) setDuration(dur);
                if (bufEnd !== bufferedEnd) setBufferedEnd(bufEnd);
              }

              if (autoSkipEnabledRef.current && dur > 30) {
                const active = findActiveSkip(
                  skipIntervals,
                  cur,
                  skippedSegmentsRef.current
                );
                if (active) {
                  const key = `${active.type}:${active.start}:${active.end}`;
                  skippedSegmentsRef.current.add(key);
                  vid.currentTime = active.end;
                  currentTimeRef.current = active.end;
                  syncTimelineDom(active.end, dur, bufEnd);
                  setCurrentTime(active.end);
                  onNotify?.(`Auto-skipped ${active.type.toUpperCase()}`);
                }
              }

              // Trigger auto-advance when autoplayNext is enabled near episode end
              if (
                !isMovie &&
                autoplayNext &&
                onNextEpisode &&
                !nextEpDismissed &&
                !nextEpAutoFiredRef.current &&
                dur > 60 &&
                dur - cur <= 0.6
              ) {
                nextEpAutoFiredRef.current = true;
                onNextEpisode();
              }

              if (dur > 0 && Math.abs(cur - lastReportedTimeRef.current) >= 4) {
                lastReportedTimeRef.current = cur;
                onTimeProgress?.(Math.round((cur / dur) * 100), cur, dur);
              }
            }}
            onEnded={(e) => {
              setIsPlaying(false);
              setControlsVisible(true);
              const vid = e.currentTarget;
              const validDur =
                Number.isFinite(vid.duration) && vid.duration > 0
                  ? vid.duration
                  : durationRef.current;
              if (validDur > 0) {
                onTimeProgress?.(100, validDur, validDur);
              }
              if (!isMovie && onNextEpisode && !nextEpAutoFiredRef.current) {
                if (autoplayNext && !nextEpDismissed) {
                  nextEpAutoFiredRef.current = true;
                  onNotify?.(`Auto-playing EP ${resolvedNextEpisodeInfo?.episodeNumber ?? episodeNumber + 1}`);
                  onNextEpisode();
                } else {
                  onNotify?.(`Finished EP ${episodeNumber} — Next episode ready`);
                }
              }
            }}
            onError={() => {
              if (stream && !resolutionError) {
                setResolutionError({
                  name: 'StreamResolutionError',
                  code: 'UPSTREAM_ERROR',
                  message: `${stream.providerName} failed during playback — try another source.`,
                  attemptedProviders: [stream.providerId],
                  canRetrySkipFirst: provider === 'auto' && !skipFirstAttempt,
                  details: {},
                });
              }
            }}
            className={`bg-black ${videoAspectClass}`}
          />
        </div>

        {/* Double-tap seek ripple toast */}
        <AnimatePresence>
          {seekRipple && (
            <motion.div
              key={seekRipple.id}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.25 }}
              className={`pointer-events-none absolute top-1/2 z-[35] -translate-y-1/2 rounded-full border border-white/15 bg-black/65 px-5 py-3 text-sm font-bold text-white backdrop-blur-md ${
                seekRipple.side === 'left' ? 'left-12 sm:left-20' : 'right-12 sm:right-20'
              }`}
            >
              {seekRipple.delta > 0 ? `+${seekRipple.delta}s` : `${seekRipple.delta}s`}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2. Custom HTML Subtitle Renderer (respects subtitlesEnabled!) */}
        {subtitlesEnabled && selectedSubtitleId && activeCue && !pauseIdleOverlay && (
          <div
            data-testid="custom-subtitle-overlay"
            style={{ bottom: `${subtitleBottomPx}px` }}
            className="pointer-events-none absolute inset-x-0 z-[52] flex justify-center px-4 transition-[transform,opacity] duration-200"
          >
            <span style={customSubtitleStyle}>{activeCue.text}</span>
          </div>
        )}

        {/* Buffering / Loading Screen (split logo clip-path reveal + delayed stall spinner) */}
        <PlayerBufferingOverlay
          visible={isBufferingOverlayVisible}
          isInitialLoad={isInitialLoadPhase}
          progress={loadProgress}
          title={title}
          logoUrl={logoUrl}
          backdropUrl={posterUrl}
          onBack={() => {
            void releaseBrowserLandscape();
            onBack?.();
          }}
          backLabel={backLabel}
        />

        {/* Content Advisories Overlay (honest 4-tier priority, top-left) */}
        <PlayerContentWarnings
          visible={
            warningsVisible &&
            !isBufferingOverlayVisible &&
            !resolutionError &&
            !activeSidePanelOpen &&
            openMenu !== 'tech-info'
          }
          ageRating={resolvedAdvisories.ageRating}
          warnings={resolvedAdvisories.warnings}
          fallbackText={resolvedAdvisories.fallbackText}
        />

        {/* Paused-idle frame dim scrim */}
        <AnimatePresence>
          {pauseIdleOverlay && !activeSidePanelOpen && (
            <motion.div
              key="player-pause-scrim"
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28 }}
              className="pointer-events-none absolute inset-0 z-[36] bg-gradient-to-tr from-black/75 via-black/40 to-black/25"
            />
          )}
        </AnimatePresence>

        {/* Locked State — only Lock button visible */}
        {isLocked && (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-[65] flex justify-end"
            style={{
              paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
              paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setIsLocked(false);
                showControlsTemporarily();
              }}
              aria-label="Unlock controls"
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white backdrop-blur-md transition-transform hover:bg-black/80 active:scale-95"
            >
              <Lock className="h-5 w-5 fill-white text-white" strokeWidth={2} />
            </button>
          </div>
        )}

        {/* Bottom & Top Gradient Scrims */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: hudVisible ? 1 : 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-0 z-20"
        >
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 to-transparent" />
          <div className="absolute inset-x-0 top-[40%] bottom-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent" />
        </motion.div>

        {/* Playback Error Card */}
        {resolutionError && !isLoadingStream && (
          <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-4">
            <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/12 bg-[#0A0A0A]/95 p-5 text-center shadow-2xl backdrop-blur-xl">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white">
                <AlertCircle className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold tracking-tight text-white">
                {resolutionError.code === 'P2P_STREAM_UNSUPPORTED'
                  ? 'P2P Stream Detected'
                  : 'Playback unavailable'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-gray-400">
                {resolutionError.message}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResolutionError(null);
                    setRetryNonce((n) => n + 1);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black transition-transform hover:scale-[1.02] active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>

                <button
                  type="button"
                  onClick={handleTryAnotherSource}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-white/15 bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-white/30"
                >
                  Change Source
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Hold-for-2x floating indicator (visible top-center even when HUD is auto-hidden) */}
        <AnimatePresence>
          {hold2xActive && (
            <div
              style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}
              className="pointer-events-none absolute inset-x-0 top-0 z-[45] flex justify-center"
            >
              <motion.span
                key="hold-2x-pill"
                data-testid="player-hold-2x-pill"
                initial={{ opacity: 0, scale: 0.9, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3.5 py-1 text-sm font-bold tabular-nums text-white shadow-xl backdrop-blur-md"
              >
                <FastForward className="h-3.5 w-3.5 fill-white text-white" />
                <span>2x</span>
              </motion.span>
            </div>
          )}
        </AnimatePresence>

        {/* 3. Top Header: Speed indicator (top-center) + Watch-together, Lock, Back (top-right) */}
        <motion.div
          initial={false}
          animate={{ opacity: hudVisible ? 1 : 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setIsHoveringControls(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setIsHoveringControls(false);
          }}
          style={{
            paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
            paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
          }}
          className={`absolute inset-x-0 top-0 z-40 flex items-center justify-between ${
            hudVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="min-w-0 flex-1" />

          {/* Top-center playback speed indicator (shown briefly on change or when != 1x, suppressed during Hold 2x) */}
          <div className="flex flex-1 justify-center">
            <AnimatePresence>
              {!hold2xActive && (speedToast || playbackRate !== 1) && (
                <motion.span
                  key={speedToast ?? `rate-${playbackRate}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="rounded-full border border-white/15 bg-black/55 px-3 py-1 text-sm font-semibold tabular-nums text-white backdrop-blur-md drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
                >
                  {speedToast ?? `${playbackRate}x`}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="flex flex-1 items-center justify-end gap-3 sm:gap-5">
            {onWatchTogether && (
              <button
                type="button"
                onClick={onWatchTogether}
                aria-label="Watch together"
                className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors active:bg-white/10"
              >
                <Users className="h-6 w-6" strokeWidth={2} />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setSubtitlesDrawerOpen(false);
                setIsLocked(true);
              }}
              aria-label="Lock player controls"
              className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors active:bg-white/10"
            >
              {isLocked ? (
                <Lock className="h-6 w-6 fill-white" strokeWidth={2} />
              ) : (
                <Unlock className="h-6 w-6" strokeWidth={2} />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                void releaseBrowserLandscape();
                onBack?.();
              }}
              aria-label={backLabel}
              className="flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors active:bg-white/10"
            >
              <ArrowLeft className="h-6 w-6" strokeWidth={2} />
            </button>
          </div>
        </motion.div>

        {/* 4. Center Transport Controls (↺10 · Play/Pause · ↻10) */}
        {!resolutionError && !isBufferingOverlayVisible && (
          <motion.div
            initial={false}
            animate={{
              opacity: hudVisible ? 1 : 0,
              scale: hudVisible ? 1 : 0.94,
            }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center pb-14"
          >
            <div
              className={`flex items-center ${
                isCompactStage ? 'gap-12' : 'gap-16 sm:gap-20'
              } ${hudVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                onClick={() => seekRelative(-seekStepSeconds)}
                aria-label={`Skip back ${seekStepSeconds} seconds`}
                className="relative flex h-14 w-14 items-center justify-center rounded-full text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] active:bg-white/10"
              >
                <motion.span
                  key={rewindSpin}
                  initial={rewindSpin > 0 ? { rotate: -35 } : false}
                  animate={{ rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  className="inline-flex"
                >
                  <RotateCcw className="h-10 w-10" strokeWidth={1.8} />
                </motion.span>
                <span className="absolute mt-1 text-[11px] font-bold tabular-nums text-white">
                  {seekStepSeconds}
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-16 w-16 items-center justify-center rounded-full text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.9)] active:bg-white/10"
              >
                {isPlaying ? (
                  <Pause className="h-14 w-14 fill-white text-white" strokeWidth={1.5} />
                ) : (
                  <Play className="ml-1 h-14 w-14 fill-white text-white" strokeWidth={1.5} />
                )}
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.86 }}
                onClick={() => seekRelative(seekStepSeconds)}
                aria-label={`Skip forward ${seekStepSeconds} seconds`}
                className="relative flex h-14 w-14 items-center justify-center rounded-full text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] active:bg-white/10"
              >
                <motion.span
                  key={forwardSpin}
                  initial={forwardSpin > 0 ? { rotate: 35 } : false}
                  animate={{ rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  className="inline-flex"
                >
                  <RotateCw className="h-10 w-10" strokeWidth={1.8} />
                </motion.span>
                <span className="absolute mt-1 text-[11px] font-bold tabular-nums text-white">
                  {seekStepSeconds}
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* 8. Skip Intro / Skip Outro Button with GPU countdown bar */}
        <AnimatePresence>
          {showSkipButton &&
            !resolutionError &&
            !isBufferingOverlayVisible &&
            !activeSidePanelOpen &&
            !isLocked &&
            !pauseIdleOverlay && (
              <motion.div
                key="player-skip-intro"
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                style={{ left: 'max(1.5rem, env(safe-area-inset-left))' }}
                className={`pointer-events-auto absolute z-[44] ${
                  hudVisible
                    ? isCompactStage
                      ? 'bottom-[154px]'
                      : 'bottom-[214px]'
                    : isCompactStage
                      ? 'bottom-5'
                      : 'bottom-8'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeSkip) {
                      skippedSegmentsRef.current.add(
                        `${activeSkip.type}:${activeSkip.start}:${activeSkip.end}`
                      );
                    } else if (stream?.intro) {
                      skippedSegmentsRef.current.add(
                        `provider-intro:${stream.intro.start}:${stream.intro.end}`
                      );
                    }
                    seekToTime(skipTargetEnd);
                    onNotify?.(skipButtonLabel);
                  }}
                  className={`relative flex items-center gap-2.5 overflow-hidden rounded-2xl border border-white/15 bg-black/75 font-semibold text-white backdrop-blur-md transition-transform hover:bg-black/85 active:scale-95 ${
                    isCompactStage
                      ? 'min-h-[42px] px-4 py-2 text-sm'
                      : 'min-h-[48px] px-5 py-3 text-base'
                  }`}
                >
                  <SkipForward className="relative z-10 h-5 w-5" strokeWidth={2} />
                  <span className="relative z-10">{skipButtonLabel}</span>
                  {/* GPU scaleX countdown bar */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/15"
                  >
                    <span
                      className="block h-full w-full origin-left bg-white/90 will-change-transform"
                      style={{ transform: `scaleX(${skipCountdownRatio.toFixed(4)})` }}
                    />
                  </span>
                </button>
              </motion.div>
            )}
        </AnimatePresence>

        {/* Next Episode Card (never shown on movies) */}
        {resolvedNextEpisodeInfo && (
          <PlayerNextEpisodeCard
            visible={
              showNextEpisodeCard &&
              !isBufferingOverlayVisible &&
              !resolutionError &&
              !activeSidePanelOpen &&
              !showSkipButton &&
              !pauseIdleOverlay
            }
            compact={isCompactStage}
            episodeNumber={resolvedNextEpisodeInfo.episodeNumber}
            title={resolvedNextEpisodeInfo.title}
            stillUrl={resolvedNextEpisodeInfo.imageUrl}
            autoAdvanceActive={autoplayNext && !nextEpDismissed}
            countdownProgress={nextEpisodeCountdownProgress}
            secondsRemaining={remainingSeconds}
            hudOffsetBottomClass={
              hudVisible
                ? isCompactStage
                  ? 'bottom-[74px]'
                  : 'bottom-[104px]'
                : isCompactStage
                  ? 'bottom-5'
                  : 'bottom-8'
            }
            onPlayNow={() => {
              nextEpAutoFiredRef.current = true;
              onNextEpisode?.();
            }}
            onCancel={() => setNextEpDismissed(true)}
          />
        )}

        {/* 5–7. Bottom Metadata + Progress Bar + Timestamp + Bottom Toolbar */}
        <motion.div
          initial={false}
          animate={{ opacity: hudVisible ? 1 : 0, y: hudVisible ? 0 : 10 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setIsHoveringControls(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setIsHoveringControls(false);
          }}
          style={{
            paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
            paddingBottom: isCompactStage
              ? 'max(1rem, env(safe-area-inset-bottom))'
              : 'max(1.5rem, env(safe-area-inset-bottom))',
          }}
          className={`absolute inset-x-0 bottom-0 z-40 px-6 pt-4 ${
            isCompactStage ? 'pb-4' : 'pb-6'
          } ${hudVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
          {/* Metadata Block */}
          <div className={`${isCompactStage ? 'mb-2' : 'mb-3'} max-w-4xl`}>
            <h1 className="truncate text-2xl font-bold leading-tight tracking-tight text-white">
              {title}
            </h1>
            {!isMovie && (
              <p className="mt-0.5 truncate text-sm font-medium text-white/90">
                S{seasonNumber} E{episodeNumber} · {resolvedEpisodeTitle}
              </p>
            )}
            {technicalBadges.length > 0 && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-white/85">
                {technicalBadges.map((badge) => (
                  <span key={badge}>{badge}</span>
                ))}
              </div>
            )}
            {yearRangeLabel && (
              <p className="mt-0.5 text-xs font-medium text-gray-400">
                {yearRangeLabel}
              </p>
            )}
          </div>

          {/* Progress Bar (GPU-composited via transform: scaleX & translate3d) */}
          <div
            ref={(el) => {
              scrubberRef.current = el;
              scrubberContainerRef.current = el;
            }}
            role="slider"
            tabIndex={0}
            aria-label="Seek timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={handleScrubPointerUp}
            onPointerLeave={() => setHoverPercent(null)}
            className={`group/scrubber relative flex h-7 cursor-pointer items-center touch-none ${
              hudVisible || (pauseIdleOverlay && !isLocked && !activeSidePanelOpen)
                ? 'pointer-events-auto'
                : 'pointer-events-none'
            }`}
          >
            {hoverPercent !== null && duration > 0 && (
              <div
                style={{ left: `${hoverPercent * 100}%` }}
                className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md border border-white/12 bg-black/85 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow"
              >
                {formatPlayerClock(hoverPercent * duration)}
              </div>
            )}

            <div className="relative h-1 w-full rounded-full bg-white/25 transition-[transform] duration-150 group-hover/scrubber:scale-y-125">
              <div
                ref={bufferFillRef}
                style={{ transform: `scaleX(${duration > 0 ? Math.min(1, bufferedEnd / duration) : 0})` }}
                className="absolute inset-0 origin-left rounded-full bg-white/30 will-change-transform"
              />
              <div
                ref={progressFillRef}
                style={{ transform: `scaleX(${duration > 0 ? Math.min(1, currentTime / duration) : 0})` }}
                className="absolute inset-0 origin-left rounded-full bg-white will-change-transform"
              />
              <span
                ref={thumbRef}
                style={{
                  transform: `translate3d(${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%, -50%, 0)`,
                }}
                className="pointer-events-none absolute top-1/2 left-0 h-3 w-full will-change-transform"
              >
                <span
                  className={`block h-3 w-3 -translate-x-1/2 rounded-full bg-white shadow transition-transform duration-150 ${
                    isScrubbing || hoverPercent !== null
                      ? 'scale-125'
                      : 'scale-100'
                  }`}
                />
              </span>
            </div>
          </div>

          {/* Bottom Toolbar + Right-Aligned Timestamp */}
          <div className="mt-1 flex items-center justify-between gap-4">
            <div className="relative flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-3">
              {/* 1. Next Episode */}
              <button
                type="button"
                disabled={!onNextEpisode}
                onClick={() => {
                  setOpenMenu(null);
                  onNextEpisode?.();
                }}
                aria-label={nextEpisodeLabel || 'Next Episode'}
                className="flex h-10 w-10 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 active:bg-white/15 disabled:opacity-35"
              >
                <SkipForward className="h-6 w-6" strokeWidth={2} />
              </button>

              {/* 2. CC / Subtitles */}
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setSubtitlesDrawerOpen(true);
                }}
                aria-label="Subtitles"
                className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors active:bg-white/15 ${
                  selectedSubtitleId
                    ? 'bg-white/15 text-white'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                <Captions className="h-6 w-6" strokeWidth={2} />
              </button>

              {/* 3. Audio Tracks (hidden if stream exposes zero real audio tracks) */}
              {hlsAudioTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setOpenMenu((m) => (m === 'audio' ? null : 'audio'))
                  }
                  aria-label="Audio Tracks"
                  aria-expanded={openMenu === 'audio'}
                  className={`flex h-11 w-11 items-center justify-center rounded-md transition-colors active:bg-white/15 ${
                    openMenu === 'audio'
                      ? 'bg-white text-black'
                      : 'text-white hover:bg-white/10'
                  }`}
                >
                  <Volume2 className="h-6 w-6" strokeWidth={2} />
                </button>
              )}

              {!toolbarCollapsed && (
                <>
                  {/* 4. Download (only rendered when actually implemented) */}
                  {onDownloadEpisode && (
                    <button
                      type="button"
                      onClick={onDownloadEpisode}
                      aria-label="Download episode"
                      className="flex h-11 w-11 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 active:bg-white/15"
                    >
                      <CloudDownload className="h-6 w-6" strokeWidth={2} />
                    </button>
                  )}

                  {/* 5. Episodes */}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenu((m) => (m === 'episodes' ? null : 'episodes'))
                    }
                    aria-label="Episodes"
                    aria-expanded={openMenu === 'episodes'}
                    className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors active:bg-white/15 ${
                      openMenu === 'episodes'
                        ? 'bg-white text-black'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <ListVideo className="h-6 w-6" strokeWidth={2} />
                  </button>

                  {/* 6. Playback Speed */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenu((m) => (m === 'speed' ? null : 'speed'))
                      }
                      aria-label="Playback Speed"
                      aria-expanded={openMenu === 'speed'}
                      className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors active:bg-white/15 ${
                        openMenu === 'speed' || playbackRate !== 1
                          ? 'bg-white/15 text-white'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <Gauge className="h-6 w-6" strokeWidth={2} />
                    </button>

                    <AnimatePresence>
                      {openMenu === 'speed' && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.18 }}
                          className="absolute bottom-12 left-0 z-50 w-36 space-y-1 rounded-xl border border-white/12 bg-[#0A0A0A]/95 p-2 text-xs text-white shadow-2xl backdrop-blur-xl"
                        >
                          <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Speed
                          </p>
                          {PLAYBACK_SPEED_OPTIONS.map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => applyPlaybackSpeed(spd)}
                              className={`flex min-h-[34px] w-full items-center justify-between rounded-lg px-2.5 font-semibold ${
                                playbackRate === spd
                                  ? 'bg-white text-black'
                                  : 'text-white/85 hover:bg-white/10'
                              }`}
                            >
                              <span>{spd}x</span>
                              {playbackRate === spd && (
                                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                              )}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* 7. Aspect Ratio */}
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = cycleAspectRatio(aspectRatio);
                      setAspectRatio(nextMode);
                      const nextLabel =
                        ASPECT_RATIO_OPTIONS.find((opt) => opt.id === nextMode)
                          ?.label ?? nextMode;
                      onNotify?.(`Aspect ratio: ${nextLabel}`);
                    }}
                    aria-label="Aspect Ratio"
                    className="flex h-10 w-10 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 active:bg-white/15"
                  >
                    <RectangleHorizontal className="h-6 w-6" strokeWidth={2} />
                  </button>

                  {/* 8. Fullscreen */}
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                    className="flex h-10 w-10 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10 active:bg-white/15"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-6 w-6" strokeWidth={2} />
                    ) : (
                      <Maximize2 className="h-6 w-6" strokeWidth={2} />
                    )}
                  </button>

                  {/* 9. Technical Info */}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenu((m) => (m === 'tech-info' ? null : 'tech-info'))
                    }
                    aria-label="Technical Info"
                    aria-expanded={openMenu === 'tech-info'}
                    className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors active:bg-white/15 ${
                      openMenu === 'tech-info'
                        ? 'bg-white text-black'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <Info className="h-6 w-6" strokeWidth={2} />
                  </button>

                  {/* 10. Video Tuning */}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenu((m) =>
                        m === 'video-tuning' ? null : 'video-tuning'
                      )
                    }
                    aria-label="Video Tuning"
                    aria-expanded={openMenu === 'video-tuning'}
                    className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors active:bg-white/15 ${
                      openMenu === 'video-tuning'
                        ? 'bg-white text-black'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <Wrench className="h-6 w-6" strokeWidth={2} />
                  </button>

                  {/* Comments & Stream Options (preserved existing capability) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenu((m) => (m === 'more' ? null : 'more'))
                      }
                      aria-label="Episode options"
                      aria-expanded={openMenu === 'more'}
                      className="flex h-10 w-10 items-center justify-center rounded-md text-white/85 transition-colors hover:bg-white/10 hover:text-white active:bg-white/15"
                    >
                      <Settings className="h-5 w-5" strokeWidth={2} />
                    </button>

                    <AnimatePresence>
                      {openMenu === 'more' && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.18 }}
                          className="absolute bottom-12 left-0 z-50 w-56 overflow-hidden rounded-xl border border-white/12 bg-[#0A0A0A]/95 py-1.5 text-xs text-white shadow-2xl backdrop-blur-xl"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenu(null);
                              setSubtitlesDrawerOpen(false);
                              setCommentsOpen(true);
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/10"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span>
                              Comments
                              {commentsResult?.count ? ` (${commentsResult.count})` : ''}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpenMenu('settings')}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/10"
                          >
                            <Settings className="h-4 w-4" />
                            <span>Stream Source &amp; Quality</span>
                          </button>
                          {onToggleFavorite && (
                            <button
                              type="button"
                              onClick={() => {
                                onToggleFavorite();
                                setOpenMenu(null);
                              }}
                              className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/10"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  isFavorite ? 'fill-white text-white' : ''
                                }`}
                              />
                              <span>
                                {isFavorite
                                  ? 'Remove from Favorites'
                                  : 'Favorite Anime'}
                              </span>
                            </button>
                          )}
                          {onToggleWatched && (
                            <button
                              type="button"
                              onClick={() => {
                                onToggleWatched();
                                setOpenMenu(null);
                              }}
                              className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/10"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {isWatched ? 'Watched' : 'Mark as Watched'}
                              </span>
                            </button>
                          )}
                          {onOpenAnimeDetails && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenu(null);
                                onOpenAnimeDetails();
                              }}
                              className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/10"
                            >
                              <Info className="h-4 w-4" />
                              <span>Go to Show Details</span>
                            </button>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {openMenu === 'settings' && (
                      <div className="absolute bottom-12 left-0 z-50 max-h-64 w-64 space-y-2 overflow-y-auto rounded-xl border border-white/12 bg-[#0A0A0A]/95 p-3 text-xs text-white shadow-2xl backdrop-blur-xl">
                        {onAudioModeChange && (
                          <div className="border-b border-white/10 pb-2">
                            <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Stream Version
                            </p>
                            <div className="flex gap-1.5">
                              {(['SUB', 'DUB'] as const).map((mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  onClick={() => {
                                    onAudioModeChange(mode);
                                    setOpenMenu(null);
                                  }}
                                  className={`flex min-h-[34px] flex-1 items-center justify-center rounded-lg border font-semibold transition-colors ${
                                    audioMode === mode
                                      ? 'border-white bg-white text-black'
                                      : 'border-white/15 bg-[#111111] text-white/85 hover:bg-white/10'
                                  }`}
                                >
                                  {mode}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div>
                          <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Stream Source
                          </p>
                          {STREAM_PROVIDER_OPTIONS.map((opt) => {
                            const status = providerStatuses.find(
                              (s) => s.id === opt.id
                            );
                            const active = provider === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => selectManualProvider(opt.id)}
                                className={`flex min-h-[36px] w-full items-center justify-between rounded-lg px-2.5 font-medium ${
                                  active
                                    ? 'bg-white text-black'
                                    : 'text-white/85 hover:bg-white/10'
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                <span className="ml-2 shrink-0 text-[10px] opacity-65">
                                  {status?.configured
                                    ? 'Ready'
                                    : active
                                      ? 'Active'
                                      : ''}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {qualityLevels.length > 0 && (
                          <div className="border-t border-white/10 pt-2">
                            <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              Quality
                            </p>
                            <button
                              type="button"
                              onClick={() => handleQualityChange(-1)}
                              className={`flex min-h-[34px] w-full items-center justify-between rounded-lg px-2.5 font-medium ${
                                selectedQuality === -1
                                  ? 'bg-white text-black'
                                  : 'text-white/85 hover:bg-white/10'
                              }`}
                            >
                              <span>Auto</span>
                              {selectedQuality === -1 && (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {qualityLevels.map((lvl) => (
                              <button
                                key={lvl.index}
                                type="button"
                                onClick={() => handleQualityChange(lvl.index)}
                                className={`flex min-h-[34px] w-full items-center justify-between rounded-lg px-2.5 font-medium ${
                                  selectedQuality === lvl.index
                                    ? 'bg-white text-black'
                                    : 'text-white/85 hover:bg-white/10'
                                }`}
                              >
                                <span>{lvl.label}</span>
                                {selectedQuality === lvl.index && (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* 11. Collapse / expand toolbar chevron */}
              <button
                type="button"
                onClick={() => setToolbarCollapsed((prev) => !prev)}
                aria-label={
                  toolbarCollapsed ? 'Expand toolbar' : 'Collapse toolbar'
                }
                className="flex h-10 w-10 items-center justify-center rounded-md text-white/85 transition-colors hover:bg-white/10 hover:text-white active:bg-white/15"
              >
                <ChevronLeft
                  className={`h-6 w-6 transition-transform duration-200 ${
                    toolbarCollapsed ? 'rotate-180' : ''
                  }`}
                  strokeWidth={2}
                />
              </button>
            </div>

            <span
              ref={timeTextRef}
              className="shrink-0 text-sm font-semibold tabular-nums text-white/85"
            >
              {formatAppleTvClock(currentTime)} / {formatAppleTvClock(duration)}
            </span>
          </div>
        </motion.div>

        {/* 9. Shared "You're Watching" Overlay (Pause screen >2s idle OR right-side panels) */}
        <PlayerYoureWatchingOverlay
          visible={
            (openMenu === 'episodes' ||
              openMenu === 'audio' ||
              openMenu === 'video-tuning' ||
              pauseIdleOverlay) &&
            !isBufferingOverlayVisible &&
            !resolutionError
          }
          title={title}
          logoUrl={logoUrl}
          isMovie={isMovie}
          seasonNumber={seasonNumber}
          episodeNumber={episodeNumber}
          episodeTitle={resolvedEpisodeTitle}
          episodeDescription={resolvedEpisodeDescription}
        />

        {/* 10. Audio Tracks Panel (real tracks only) */}
        <PlayerAudioPanel
          isOpen={openMenu === 'audio'}
          onClose={() => setOpenMenu(null)}
          audioTracks={hlsAudioTracks}
          selectedTrackIndex={selectedHlsAudio}
          onSelectTrack={handleAudioTrackChange}
        />

        {/* 11. Episodes Panel */}
        <PlayerEpisodesPanel
          isOpen={openMenu === 'episodes'}
          onClose={() => setOpenMenu(null)}
          seasons={seasons}
          episodes={episodes}
          currentSeasonNumber={seasonNumber}
          currentEpisodeNumber={episodeNumber}
          fallbackImageUrl={posterUrl}
          getEpisodeProgress={getEpisodeProgress}
          isEpisodeWatched={isEpisodeWatched}
          onSelectEpisode={(sNum, eNum) => {
            if (onSelectSeasonEpisode) {
              onSelectSeasonEpisode(sNum, eNum);
            } else {
              onSelectEpisode?.(eNum);
            }
          }}
        />

        {/* 12. Technical Info Overlay */}
        <PlayerTechInfoOverlay
          isOpen={openMenu === 'tech-info'}
          onClose={() => setOpenMenu(null)}
          data={techInfoData}
        />

        {/* 13. Video Tuning Panel */}
        <PlayerVideoTuningPanel
          isOpen={openMenu === 'video-tuning'}
          onClose={() => setOpenMenu(null)}
          tuning={effectiveVideoTuning}
          onChangeTuning={handleVideoTuningChange}
        />

        {/* Animated 3-Column Subtitles & Styling Drawer */}
        <SubtitleSettingsOverlay
          isOpen={subtitlesDrawerOpen}
          onClose={() => setSubtitlesDrawerOpen(false)}
          languageGroups={languageGroups}
          selectedTrackId={selectedSubtitleId}
          onSelectTrack={(trackId) => setSelectedSubtitleId(trackId)}
          appearance={appearance}
          onChangeAppearance={updateAppearance}
          onResetAppearance={resetAppearance}
        />

        {/* Glass comments sheet floats above the player without touching playback state. */}
        <AnimatePresence>
          {commentsOpen && (
            <motion.div
              key="anikura-comments-sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[130] flex items-end md:items-stretch md:justify-end"
            >
              <button
                type="button"
                aria-label="Close episode comments"
                onClick={() => setCommentsOpen(false)}
                className="absolute inset-0 bg-black/65 backdrop-blur-[3px]"
              />
              <motion.section
                role="dialog"
                aria-modal="true"
                aria-labelledby="episode-comments-title"
                initial={{ y: 28, opacity: 0.8 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 28, opacity: 0.8 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                onTouchStart={(event) => {
                  commentsTouchStartYRef.current = event.touches[0]?.clientY ?? null;
                }}
                onTouchEnd={(event) => {
                  const startY = commentsTouchStartYRef.current;
                  const endY = event.changedTouches[0]?.clientY;
                  commentsTouchStartYRef.current = null;
                  if (startY !== null && endY !== undefined && endY - startY > 90) {
                    setCommentsOpen(false);
                  }
                }}
                className="relative z-10 flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/15 bg-[#121318]/95 text-white shadow-[0_-18px_70px_rgba(0,0,0,0.6)] backdrop-blur-2xl md:h-full md:max-h-none md:w-[430px] md:rounded-none md:border-y-0 md:border-r-0 md:border-l"
              >
                <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/25 md:hidden" />
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                  <div className="min-w-0">
                    <h2 id="episode-comments-title" className="text-lg font-bold tracking-tight">
                      Episode Comments
                    </h2>
                    <p className="mt-0.5 truncate text-xs text-white/55">
                      {title} · Episode {episodeNumber}
                      {commentsResult ? ` · ${commentsResult.count} ${commentsResult.count === 1 ? 'comment' : 'comments'}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCommentsOpen(false)}
                    aria-label="Close comments"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/18 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
                  {commentsLoading ? (
                    <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 text-sm text-white/65">
                      <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
                      <span>Loading episode comments…</span>
                    </div>
                  ) : commentsUnavailable ? (
                    <div className="flex min-h-40 flex-col items-center justify-center px-6 text-center">
                      <MessageCircle className="h-7 w-7 text-white/35" />
                      <p className="mt-3 text-sm font-semibold">Comments aren’t available for this title yet.</p>
                      <p className="mt-1 text-xs text-white/50">We couldn’t find a MAL listing to look up this episode.</p>
                    </div>
                  ) : commentsError ? (
                    <div className="flex min-h-40 flex-col items-center justify-center px-6 text-center">
                      <p className="text-sm font-semibold">Comments couldn’t be loaded.</p>
                      <p className="mt-1 text-xs text-white/50">Playback is unaffected. Please try again.</p>
                      <button
                        type="button"
                        onClick={() => setCommentsRetry((version) => version + 1)}
                        className="mt-4 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/18"
                      >
                        Try again
                      </button>
                    </div>
                  ) : commentsResult?.comments.length ? (
                    <div className="space-y-2.5">
                      {commentsResult.comments.map((comment: AnikuraComment) => {
                        const parsedTimestamp = comment.timestamp ? new Date(comment.timestamp) : null;
                        const timestamp = parsedTimestamp && Number.isFinite(parsedTimestamp.getTime())
                          ? parsedTimestamp.toLocaleString()
                          : comment.timestamp;
                        return (
                          <article key={comment.id} className="rounded-2xl border border-white/8 bg-white/[0.045] p-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[11px] font-bold text-white/75">
                                {comment.avatar ? (
                                  <img src={comment.avatar} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                                ) : (
                                  comment.username.trim().charAt(0).toUpperCase() || 'A'
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-white/90">{comment.username}</p>
                                {timestamp && <time className="mt-0.5 block truncate text-[10px] text-white/45">{timestamp}</time>}
                              </div>
                            </div>
                            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/80">{comment.body}</p>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex min-h-40 items-center justify-center px-6 text-center text-sm text-white/55">
                      No comments yet for this episode.
                    </div>
                  )}
                </div>
              </motion.section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
