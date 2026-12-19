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
  Cast,
  Check,
  CheckCircle2,
  ChevronRight,
  FastForward,
  Headphones,
  Info,
  ListVideo,
  Lock,
  Maximize2,
  Minimize2,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Play,
  RectangleHorizontal,
  RefreshCw,
  Rewind,
  Settings,
  SkipForward,
  Star,
  Unlock,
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
import type { EpisodeItem } from '../data/mockData';
import {
  ASPECT_RATIO_OPTIONS,
  clampSeekSeconds,
  computeRotatedScrubPercent,
  cycleAspectRatio,
  formatAppleTvClock,
  formatPlayerClock,
  PLAYER_CONTROLS_HIDE_DELAY_MS,
  PLAYBACK_SPEED_OPTIONS,
  releaseBrowserLandscape,
  requestBrowserLandscape,
  resolveScreenTapAction,
  shouldAutoHidePlayerControls,
  shouldRotatePortraitStage,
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
import { VideoPlayer } from './VideoPlayer';
import { SubtitleSettingsOverlay } from './SubtitleSettingsOverlay';
import {
  fetchAnikuraComments,
  resolveAnikuraIds,
  type AnikuraComment,
  type AnikuraCommentsResult,
} from '../services/anikuraCatalog';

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
  releaseYear?: string;
  badges?: string[];
  episodeNumber: number;
  episodeLabel: string;
  posterUrl?: string;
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
  episodes?: EpisodeItem[];
  onSelectEpisode?: (episodeNumber: number) => void;
  onOpenAnimeDetails?: () => void;
}

const DEFAULT_TECHNICAL_BADGES = ['1080p', 'Blu-ray', 'dts-HD', '5.1', 'HEVC'];
const FORBIDDEN_XHR_HEADERS = new Set(['referer', 'user-agent', 'origin', 'host']);

type OpenPlayerMenu = 'audio' | 'speed' | 'episodes' | 'more' | 'settings' | 'cast' | null;

export function AppleTVPlayer({
  kitsuId,
  anilistId,
  malId,
  tmdbId,
  title,
  releaseYear,
  badges,
  episodeNumber,
  episodeLabel,
  posterUrl,
  audioMode,
  onAudioModeChange,
  provider = 'auto',
  onProviderChange,
  autoSkipIntro = true,
  subtitlesEnabled = true,
  subtitleAppearance,
  onSubtitleAppearanceChange,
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
  episodes = [],
  onSelectEpisode,
  onOpenAnimeDetails,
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

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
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
  const [hlsAudioTracks, setHlsAudioTracks] = useState<HlsAudioOption[]>([]);
  const [selectedHlsAudio, setSelectedHlsAudio] = useState<number>(0);

  // Custom HTML5 subtitle state
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [parsedCues, setParsedCues] = useState<SubtitleCue[]>([]);
  const [appearance, setAppearance] = useState<PlayerSubtitleAppearance>(
    () => subtitleAppearance ?? DEFAULT_PLAYER_SUBTITLE_APPEARANCE
  );
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;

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
      onSubtitleAppearanceChange?.(next);
    },
    [onSubtitleAppearanceChange]
  );

  const resetAppearance = useCallback(() => {
    const next = { ...DEFAULT_PLAYER_SUBTITLE_APPEARANCE };
    appearanceRef.current = next;
    setAppearance(next);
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

  const activeCue = useMemo(
    () => findActiveSubtitleCue(parsedCues, currentTime, appearance.delaySeconds),
    [parsedCues, currentTime, appearance.delaySeconds]
  );

  const customSubtitleStyle = useMemo(
    () => buildCustomSubtitleStyle(appearance),
    [appearance]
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

  // Load AniSkip intro / outro / recap timestamps
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    if (duration <= 0) {
      setSkipIntervals([]);
      skippedSegmentsRef.current = new Set();
    }

    loadSkipTimesForEpisode({
      malId,
      anilistId,
      episode: episodeNumber,
      episodeLength: duration > 30 ? duration : undefined,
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
  }, [malId, anilistId, episodeNumber, duration]);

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
    setResolutionError(null);
    setStream(null);
    setNativeVideoUrl(undefined);
    setQualityLevels([]);
    setSelectedQuality(-1);
    setHlsAudioTracks([]);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    lastReportedTimeRef.current = -1;
    hasAppliedInitialSeekRef.current = false;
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

          if (hls.audioTracks?.length > 1) {
            setHlsAudioTracks(
              hls.audioTracks.map((t, idx) => ({
                index: idx,
                label: t.name || t.lang || `Audio ${idx + 1}`,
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
    video.playbackRate = playbackRate;
  }, [playbackRate]);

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
      const cap = duration || video.duration || 0;
      const clamped = clampSeekSeconds(targetSeconds, cap);
      video.currentTime = clamped;
      setCurrentTime(clamped);
      showControlsTemporarily();
    },
    [duration, showControlsTemporarily]
  );

  const seekRelative = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      const base = video ? video.currentTime : currentTime;
      seekToTime(base + delta);
    },
    [currentTime, seekToTime]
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
    e.currentTarget.setPointerCapture(e.pointerId);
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

  const handleBackdropTap = () => {
    if (isLocked) return;
    if (subtitlesDrawerOpen) {
      setSubtitlesDrawerOpen(false);
      return;
    }
    if (openMenu) {
      setOpenMenu(null);
      return;
    }
    const action = resolveScreenTapAction(controlsVisible);
    if (action === 'reveal') {
      showControlsTemporarily();
    } else {
      togglePlay();
    }
  };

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

  const showSkipButton = Boolean(activeSkip) || showProviderIntroSkip;
  const skipTargetEnd = activeSkip ? activeSkip.end : stream?.intro?.end ?? 0;
  const skipButtonLabel = activeSkip
    ? labelForSkipType(activeSkip.type)
    : 'Skip Intro';

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  const technicalBadges =
    badges && badges.length > 0 ? badges.slice(0, 5) : DEFAULT_TECHNICAL_BADGES;

  const currentAspectLabel =
    ASPECT_RATIO_OPTIONS.find((opt) => opt.id === aspectRatio)?.label ?? 'Fit';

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

  const hudVisible = controlsVisible && !isLocked && !subtitlesDrawerOpen && !commentsOpen;
  const subtitleBottomPx =
    appearance.bottomOffsetPx +
    (hudVisible ? (isCompactStage ? 104 : 164) : isCompactStage ? 22 : 36);

  return (
    <div
      ref={containerRef}
      aria-label={`Video Player: ${title} Episode ${episodeNumber}`}
      className={`player-dark-scope group fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden bg-black text-white select-none ${className}`}
    >
      {/* Automatic Landscape Stage (native landscape on horizontal screens, 90deg CSS landscape on portrait phones) */}
      <div
        data-testid="player-landscape-stage"
        data-landscape-mode={isRotatedLandscape ? 'rotated' : 'native'}
        onPointerMove={() => {
          if (!isLocked) showControlsTemporarily();
        }}
        onPointerDown={() => {
          if (!isLocked && controlsVisible) {
            showControlsTemporarily();
          }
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
        {/* 1. Custom HTML5 Video Surface (native controls & tracks disabled) */}
        <div
          onClick={handleBackdropTap}
          className="relative z-10 flex h-full w-full items-center justify-center bg-black"
        >
          <VideoPlayer
            ref={videoRef}
            videoUrl={nativeVideoUrl}
            crossOrigin={stream?.providerId === 'acuanime' ? 'anonymous' : undefined}
            poster={posterUrl}
            playsInline
            onPlay={() => {
              setIsPlaying(true);
              setIsBuffering(false);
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
            onPlaying={() => {
              setIsBuffering(false);
              setIsPlaying(true);
            }}
            onCanPlay={() => setIsBuffering(false)}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              const validDur =
                Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
              if (validDur > 0) setDuration(validDur);

              const targetStart = initialTimeRef.current;
              if (!hasAppliedInitialSeekRef.current && targetStart >= 1) {
                if (validDur === 0 || targetStart < validDur - 2) {
                  hasAppliedInitialSeekRef.current = true;
                  try {
                    vid.currentTime = targetStart;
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
              setCurrentTime(cur);
              if (dur > 0 && dur !== duration) setDuration(dur);

              if (vid.buffered.length > 0) {
                setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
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
                  setCurrentTime(active.end);
                  onNotify?.(`Auto-skipped ${active.type.toUpperCase()}`);
                }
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
                  : duration;
              if (validDur > 0) {
                onTimeProgress?.(100, validDur, validDur);
              }
              if (onNextEpisode) {
                onNotify?.(`Finished EP ${episodeNumber} — Next episode ready`);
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

        {/* 2. Custom HTML Subtitle Renderer */}
        {selectedSubtitleId && activeCue && (
          <div
            data-testid="custom-subtitle-overlay"
            style={{ bottom: `${subtitleBottomPx}px` }}
            className="pointer-events-none absolute inset-x-0 z-[55] flex justify-center px-4 transition-[bottom] duration-200"
          >
            <span style={customSubtitleStyle}>{activeCue.text}</span>
          </div>
        )}

        {/* Locked State Floating Unlock Control */}
        {isLocked && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-50 flex justify-end p-4">
            <button
              type="button"
              onClick={() => {
                setIsLocked(false);
                showControlsTemporarily();
              }}
              aria-label="Unlock controls"
              className="pointer-events-auto flex h-10 items-center gap-2 rounded-full border border-white/20 bg-black/75 px-4 text-xs font-semibold text-white backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
            >
              <Unlock className="h-4 w-4" />
              <span>Unlock</span>
            </button>
          </div>
        )}

        {/* Smooth Bottom & Subtle Top Gradient Overlays */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: hudVisible ? 1 : 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-0 z-20"
        >
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 to-transparent" />
          <div className="absolute inset-x-0 top-[44%] bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        </motion.div>

        {/* Loading / Buffering Spinner */}
        {(isLoadingStream || isBuffering) && !resolutionError && (
          <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          </div>
        )}

        {/* Playback Error Card */}
        {resolutionError && !isLoadingStream && (
          <div className="pointer-events-none absolute inset-x-0 top-16 z-40 flex justify-center px-4">
            <div className="liquid-glass-surface pointer-events-auto w-full max-w-md rounded-3xl p-5 text-center shadow-2xl">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white">
                <AlertCircle className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold tracking-tight text-white">
                {resolutionError.code === 'P2P_STREAM_UNSUPPORTED'
                  ? 'P2P Stream Detected'
                  : 'Playback unavailable'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                {resolutionError.message}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleTryAnotherSource}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition-transform hover:scale-[1.02] active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Try next mirror</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectManualProvider('fallback')}
                  className="liquid-glass inline-flex min-h-[40px] items-center rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                >
                  Fallback HLS
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3. Top Header: Top-Right Cast, Lock, and Back Arrow */}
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
          className={`absolute inset-x-0 top-0 z-40 flex items-center justify-between px-5 pt-3 sm:px-7 sm:pt-4 ${
            hudVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="min-w-0">
            {episodeLabel && (
              <p className="truncate text-xs font-medium text-white/70">
                {episodeLabel}
              </p>
            )}
          </div>

          <div className="relative flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={handleCastAction}
                aria-label="Cast"
                aria-expanded={openMenu === 'cast'}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white"
              >
                <Cast className="h-5 w-5" />
              </button>

              {openMenu === 'cast' && (
                <div className="liquid-glass-surface absolute top-11 right-0 z-50 w-56 space-y-1.5 rounded-2xl p-2.5 text-xs text-white shadow-2xl">
                  <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                    Display &amp; Output
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      void toggleFullscreen();
                    }}
                    className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 font-medium hover:bg-white/12"
                  >
                    <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
                    {isFullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenMenu('settings')}
                    className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 font-medium hover:bg-white/12"
                  >
                    <span>Source ({stream?.providerName || provider})</span>
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setSubtitlesDrawerOpen(false);
                setIsLocked(true);
              }}
              aria-label="Lock player controls"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white"
            >
              <Lock className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                void releaseBrowserLandscape();
                onBack?.();
              }}
              aria-label={backLabel}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/12 hover:text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>
        </motion.div>

        {/* 4. Center Transport Controls (Rewind 10s · Play/Pause · Forward 10s) */}
        {!resolutionError && (
          <motion.div
            initial={false}
            animate={{ opacity: hudVisible ? 1 : 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          >
            <div
              className={`flex items-center ${
                isCompactStage ? 'gap-10 -mt-12' : 'gap-12 sm:gap-16'
              } ${hudVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}
            >
              <button
                type="button"
                onClick={() => seekRelative(-seekStepSeconds)}
                aria-label={`Skip back ${seekStepSeconds} seconds`}
                className={`flex flex-col items-center justify-center rounded-full text-white/90 transition-transform hover:scale-110 hover:text-white active:scale-90 ${
                  isCompactStage ? 'h-12 w-12' : 'h-14 w-14'
                }`}
              >
                <Rewind
                  className={`${
                    isCompactStage ? 'h-6 w-6' : 'h-8 w-8'
                  } fill-white/90 text-white`}
                />
                <span className="mt-0.5 text-[10px] font-bold tabular-nums text-white/75">
                  {seekStepSeconds}s
                </span>
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`flex items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md transition-transform hover:scale-105 hover:bg-white/20 active:scale-95 ${
                  isCompactStage ? 'h-16 w-16' : 'h-20 w-20'
                }`}
              >
                {isPlaying ? (
                  <Pause
                    className={`${
                      isCompactStage ? 'h-8 w-8' : 'h-10 w-10'
                    } fill-white text-white`}
                  />
                ) : (
                  <Play
                    className={`ml-1 ${
                      isCompactStage ? 'h-8 w-8' : 'h-10 w-10'
                    } fill-white text-white`}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekRelative(seekStepSeconds)}
                aria-label={`Skip forward ${seekStepSeconds} seconds`}
                className={`flex flex-col items-center justify-center rounded-full text-white/90 transition-transform hover:scale-110 hover:text-white active:scale-90 ${
                  isCompactStage ? 'h-12 w-12' : 'h-14 w-14'
                }`}
              >
                <FastForward
                  className={`${
                    isCompactStage ? 'h-6 w-6' : 'h-8 w-8'
                  } fill-white/90 text-white`}
                />
                <span className="mt-0.5 text-[10px] font-bold tabular-nums text-white/75">
                  {seekStepSeconds}s
                </span>
              </button>
            </div>
          </motion.div>
        )}

        {/* 5. Bottom Apple TV HUD: Title + Technical Metadata + Progress Bar + Bottom Toolbar */}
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
          className={`absolute inset-x-0 bottom-0 z-40 px-5 pt-4 sm:px-8 ${
            isCompactStage ? 'pb-3' : 'pb-5'
          } ${hudVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
          <div className="mx-auto w-full max-w-6xl">
            {showSkipButton && !resolutionError && (
              <div className="mb-2 flex justify-end">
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
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xl transition-transform hover:scale-105 active:scale-95"
                >
                  <span>{skipButtonLabel}</span>
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Title & Technical Badges Row */}
            <div className={`${isCompactStage ? 'mb-1.5' : 'mb-3'} flex flex-col gap-1`}>
              <h1
                className={`truncate font-bold tracking-tight text-white ${
                  isCompactStage ? 'text-base leading-tight' : 'text-xl leading-tight sm:text-2xl'
                }`}
              >
                {title}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-wide text-white/80">
                {technicalBadges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded border border-white/25 bg-white/10 px-1.5 py-0.5 leading-none text-white/90"
                  >
                    {badge}
                  </span>
                ))}
                {releaseYear && (
                  <span className="ml-1 text-xs font-medium text-white/70">
                    {releaseYear}
                  </span>
                )}
              </div>
            </div>

            {/* Thin White Progress Slider + Left/Right Times */}
            <div>
              <div
                ref={scrubberRef}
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
                className="group/scrubber relative flex h-4 cursor-pointer items-center touch-none sm:h-5"
              >
                {hoverPercent !== null && duration > 0 && (
                  <div
                    style={{ left: `${hoverPercent * 100}%` }}
                    className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-black/85 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow"
                  >
                    {formatPlayerClock(hoverPercent * duration)}
                  </div>
                )}

                <div className="relative h-[4px] w-full overflow-hidden rounded-full bg-white/25 transition-[height] duration-150 group-hover/scrubber:h-[6px]">
                  <div
                    style={{ width: `${bufferedPct}%` }}
                    className="absolute inset-y-0 left-0 rounded-full bg-white/30"
                  />
                  <div
                    style={{
                      width: `${progressPct}%`,
                      minWidth: currentTime > 0 ? '4px' : '0px',
                    }}
                    className="absolute inset-y-0 left-0 rounded-full bg-white"
                  />
                </div>
              </div>

              <div className="mt-0.5 flex items-center justify-between text-[11px] font-medium tabular-nums text-white/65">
                <span>{formatAppleTvClock(currentTime)}</span>
                <span>{formatAppleTvClock(duration)}</span>
              </div>
            </div>

            {/* Bottom Toolbar */}
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 sm:mt-2.5">
              <div className="relative flex flex-wrap items-center gap-1 sm:gap-2">
                {/* CC / Subtitles Drawer Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setSubtitlesDrawerOpen(true);
                  }}
                  aria-label="Subtitles"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    selectedSubtitleId
                      ? 'bg-white/18 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Captions className="h-4 w-4" />
                  <span className="hidden sm:inline">Subtitles</span>
                </button>

                {/* Episode comments remain available even when this title has no MAL mapping. */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setSubtitlesDrawerOpen(false);
                    setCommentsOpen(true);
                  }}
                  aria-label={
                    commentsResult?.count
                      ? `Episode comments, ${commentsResult.count}`
                      : 'Episode comments'
                  }
                  aria-expanded={commentsOpen}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    commentsOpen
                      ? 'bg-white/18 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Comments</span>
                  {Boolean(commentsResult?.count) && (
                    <span className="min-w-4 rounded-full bg-white/15 px-1 text-center text-[10px] tabular-nums">
                      {commentsResult!.count > 99 ? '99+' : commentsResult!.count}
                    </span>
                  )}
                </button>

                {/* Audio Tracks */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'audio' ? null : 'audio'))}
                    aria-label="Audio Tracks"
                    aria-expanded={openMenu === 'audio'}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Headphones className="h-4 w-4" />
                    <span>{audioMode}</span>
                  </button>

                  {openMenu === 'audio' && (
                    <div className="liquid-glass-surface absolute bottom-11 left-0 z-50 w-52 space-y-2 rounded-2xl p-2.5 text-xs text-white shadow-2xl">
                      <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-white/50">
                        Audio Language
                      </p>
                      <div className="flex gap-1.5">
                        {(['SUB', 'DUB'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              onAudioModeChange?.(mode);
                              setOpenMenu(null);
                            }}
                            className={`flex-1 rounded-xl py-2 font-semibold ${
                              audioMode === mode
                                ? 'bg-white text-black'
                                : 'bg-white/10 text-white hover:bg-white/20'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>

                      {hlsAudioTracks.length > 1 && (
                        <div className="space-y-1 border-t border-white/10 pt-2">
                          {hlsAudioTracks.map((tr) => (
                            <button
                              key={tr.index}
                              type="button"
                              onClick={() => handleAudioTrackChange(tr.index)}
                              className={`flex min-h-[34px] w-full items-center justify-between rounded-xl px-2.5 font-medium ${
                                selectedHlsAudio === tr.index
                                  ? 'bg-white text-black'
                                  : 'text-white/85 hover:bg-white/12'
                              }`}
                            >
                              <span className="truncate">{tr.label}</span>
                              {selectedHlsAudio === tr.index && (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Playback Speed */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'speed' ? null : 'speed'))}
                    aria-label="Playback Speed"
                    aria-expanded={openMenu === 'speed'}
                    className="inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-semibold tabular-nums text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    {playbackRate}x
                  </button>

                  {openMenu === 'speed' && (
                    <div className="liquid-glass-surface absolute bottom-11 left-0 z-50 w-36 space-y-1 rounded-2xl p-2 text-xs text-white shadow-2xl">
                      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                        Speed
                      </p>
                      {PLAYBACK_SPEED_OPTIONS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => {
                            setPlaybackRate(spd);
                            setOpenMenu(null);
                          }}
                          className={`flex min-h-[34px] w-full items-center justify-between rounded-xl px-2.5 font-semibold ${
                            playbackRate === spd
                              ? 'bg-white text-black'
                              : 'text-white/85 hover:bg-white/12'
                          }`}
                        >
                          <span>{spd}x</span>
                          {playbackRate === spd && <Check className="h-3.5 w-3.5" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Aspect Ratio Cycler */}
                <button
                  type="button"
                  onClick={() => {
                    const nextMode = cycleAspectRatio(aspectRatio);
                    setAspectRatio(nextMode);
                    const nextLabel =
                      ASPECT_RATIO_OPTIONS.find((opt) => opt.id === nextMode)?.label ??
                      nextMode;
                    onNotify?.(`Aspect ratio: ${nextLabel}`);
                  }}
                  aria-label="Aspect Ratio"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RectangleHorizontal className="h-4 w-4" />
                  <span>{currentAspectLabel}</span>
                </button>

                {/* Episodes Menu */}
                {episodes.length > 1 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenu((m) => (m === 'episodes' ? null : 'episodes'))
                      }
                      aria-label="Episodes"
                      aria-expanded={openMenu === 'episodes'}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <ListVideo className="h-4 w-4" />
                      <span className="hidden sm:inline">Episodes</span>
                    </button>

                    {openMenu === 'episodes' && (
                      <div className="liquid-glass-surface absolute bottom-11 left-0 z-50 max-h-56 w-68 overflow-y-auto rounded-2xl p-2 text-xs text-white shadow-2xl">
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                          Episodes ({episodes.length})
                        </p>
                        {episodes.map((ep) => {
                          const active = ep.number === episodeNumber;
                          return (
                            <button
                              key={ep.number}
                              type="button"
                              onClick={() => {
                                onSelectEpisode?.(ep.number);
                                setOpenMenu(null);
                              }}
                              className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left ${
                                active
                                  ? 'bg-white text-black font-semibold'
                                  : 'text-white/85 hover:bg-white/12'
                              }`}
                            >
                              <span className="truncate">
                                EP {ep.number} · {ep.title}
                              </span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Next Episode */}
                {onNextEpisode && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onNextEpisode();
                    }}
                    aria-label={nextEpisodeLabel || 'Next Episode'}
                    className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}

                {/* More Options */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
                    aria-label="More playback options"
                    aria-expanded={openMenu === 'more'}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>

                  {openMenu === 'more' && (
                    <div className="liquid-glass-surface absolute bottom-11 left-0 z-50 w-52 overflow-hidden rounded-2xl py-1.5 text-xs text-white shadow-2xl">
                      {onToggleFavorite && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleFavorite();
                            setOpenMenu(null);
                          }}
                          className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/12"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              isFavorite ? 'fill-white text-white' : ''
                            }`}
                          />
                          <span>
                            {isFavorite ? 'Remove from Favorites' : 'Favorite Anime'}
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
                          className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/12"
                        >
                          <CheckCircle2
                            className={`h-4 w-4 ${isWatched ? 'text-white' : ''}`}
                          />
                          <span>{isWatched ? 'Watched' : 'Mark as Watched'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setOpenMenu('settings')}
                        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/12"
                      >
                        <Settings className="h-4 w-4" />
                        <span>Stream Source &amp; Quality</span>
                      </button>
                      {onOpenAnimeDetails && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onOpenAnimeDetails();
                          }}
                          className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left hover:bg-white/12"
                        >
                          <Info className="h-4 w-4" />
                          <span>Go to Show Details</span>
                        </button>
                      )}
                    </div>
                  )}

                  {openMenu === 'settings' && (
                    <div className="liquid-glass-surface absolute bottom-11 left-0 z-50 max-h-60 w-64 space-y-2 overflow-y-auto rounded-2xl p-3 text-xs text-white shadow-2xl">
                      <div>
                        <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                          Stream Source
                        </p>
                        {STREAM_PROVIDER_OPTIONS.map((opt) => {
                          const status = providerStatuses.find((s) => s.id === opt.id);
                          const active = provider === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => selectManualProvider(opt.id)}
                              className={`flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 font-medium ${
                                active
                                  ? 'bg-white text-black'
                                  : 'text-white/85 hover:bg-white/12'
                              }`}
                            >
                              <span>{opt.label}</span>
                              <span className="text-[10px] opacity-65">
                                {status?.configured ? 'Ready' : active ? 'Active' : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {qualityLevels.length > 0 && (
                        <div className="border-t border-white/10 pt-2">
                          <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                            Quality
                          </p>
                          <button
                            type="button"
                            onClick={() => handleQualityChange(-1)}
                            className={`flex min-h-[34px] w-full items-center justify-between rounded-xl px-2.5 font-medium ${
                              selectedQuality === -1
                                ? 'bg-white text-black'
                                : 'text-white/85 hover:bg-white/12'
                            }`}
                          >
                            <span>Auto</span>
                            {selectedQuality === -1 && <Check className="h-3.5 w-3.5" />}
                          </button>
                          {qualityLevels.map((lvl) => (
                            <button
                              key={lvl.index}
                              type="button"
                              onClick={() => handleQualityChange(lvl.index)}
                              className={`flex min-h-[34px] w-full items-center justify-between rounded-xl px-2.5 font-medium ${
                                selectedQuality === lvl.index
                                  ? 'bg-white text-black'
                                  : 'text-white/85 hover:bg-white/12'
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
              </div>

              <span className="text-xs font-medium tabular-nums text-white/75">
                {formatAppleTvClock(currentTime)} / {formatAppleTvClock(duration)}
              </span>
            </div>
          </div>
        </motion.div>

        {/* 6. Animated 3-Column Subtitles & Styling Drawer */}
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
