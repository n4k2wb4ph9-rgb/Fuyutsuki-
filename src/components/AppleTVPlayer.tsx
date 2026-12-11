import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type Hls from 'hls.js';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  FastForward,
  Info,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  Settings,
  SkipForward,
  Star,
  Volume1,
  Volume2,
  VolumeX,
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
  formatPlayerClock,
  formatRemainingClock,
  isLandscapePhoneViewport,
  PLAYER_CONTROLS_HIDE_DELAY_MS,
  PLAYER_LANDSCAPE_OVERLAY_HIDE_DELAY_MS,
  resolveLandscapeScreenTap,
  resolveScreenTapAction,
  shouldAutoHidePlayerControls,
  shouldCorrectAmbientDrift,
} from '../utils/playerControls';
import { filterEnglishSubtitles, VideoPlayer } from './VideoPlayer';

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

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;
const FORBIDDEN_XHR_HEADERS = new Set(['referer', 'user-agent', 'origin', 'host']);

type OpenPlayerMenu = 'cc' | 'airplay' | 'upnext' | 'more' | 'settings' | null;

function LyricsQuotesBubbleIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 4.5h14a2.5 2.5 0 0 1 2.5 2.5v8.5a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.2V18H5a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 5 4.5Z" />
      <path d="M9.6 9.8h-.9v1.5h1.1c0 .9-.4 1.5-1.1 1.9" />
      <path d="M14.7 9.8h-.9v1.5h1.1c0 .9-.4 1.5-1.1 1.9" />
    </svg>
  );
}

function AppleAirPlayAudioIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6.4 17.6A7.5 7.5 0 1 1 17.6 17.6" />
      <path d="M8.8 15.1A4.3 4.3 0 1 1 15.2 15.1" />
      <polygon points="12,13.5 16.4,20.2 7.6,20.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function AppleUpNextListIcon({
  className = 'h-6 w-6',
  showAutoplayBadge = true,
}: {
  className?: string;
  showAutoplayBadge?: boolean;
}) {
  return (
    <span className="relative inline-flex items-center justify-center">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="4.5" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
        <line x1="8.2" y1="7.5" x2="17.5" y2="7.5" />
        <circle cx="4.5" cy="12.5" r="0.9" fill="currentColor" stroke="none" />
        <line x1="8.2" y1="12.5" x2="19.5" y2="12.5" />
        <circle cx="4.5" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
        <line x1="8.2" y1="17.5" x2="19.5" y2="17.5" />
      </svg>
      {showAutoplayBadge && (
        <svg
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.45}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="absolute -top-0.5 -right-1 h-3 w-3 text-white/90"
          aria-hidden="true"
        >
          <path d="M2.2 5.2a3.8 3.8 0 0 1 6.4-1.8l.9.9" />
          <polyline points="9.6 2.1 9.6 4.4 7.3 4.4" />
          <path d="M9.8 6.8a3.8 3.8 0 0 1-6.4 1.8l-.9-.9" />
          <polyline points="2.4 9.9 2.4 7.6 4.7 7.6" />
        </svg>
      )}
    </span>
  );
}

export function AppleTVPlayer({
  kitsuId,
  anilistId,
  malId,
  tmdbId,
  title,
  episodeNumber,
  episodeLabel,
  posterUrl,
  audioMode,
  onAudioModeChange,
  provider = 'auto',
  onProviderChange,
  autoSkipIntro = true,
  autoplayNext = true,
  subtitlesEnabled = true,
  seekStepSeconds = 10,
  nextEpisodeLabel,
  onNextEpisode,
  onBack,
  backLabel = 'Close player',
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
  const ambientVideoRef = useRef<HTMLVideoElement>(null);
  const trackRefs = useRef<Array<HTMLTrackElement | null>>([]);
  const hlsRef = useRef<Hls | null>(null);
  const hlsBgRef = useRef<Hls | null>(null);
  const nativeFallbackUrlRef = useRef<string | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const volumeBarRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<number | null>(null);
  const landscapeTimerRef = useRef<number | null>(null);
  const lastReportedTimeRef = useRef<number>(-1);
  const initialTimeRef = useRef<number>(initialTime);
  const hasAppliedInitialSeekRef = useRef<boolean>(false);

  const [stream, setStream] = useState<ClientStreamResult | null>(null);
  const [nativeVideoUrl, setNativeVideoUrl] = useState<string | undefined>(undefined);
  const [resolutionError, setResolutionError] =
    useState<StreamResolutionErrorPayload | null>(null);
  const [providerStatuses, setProviderStatuses] = useState<ProviderStatusItem[]>([]);
  const [skipFirstAttempt, setSkipFirstAttempt] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const bitplayRefreshRef = useRef(0);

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
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [landscapePlayOverlayVisible, setLandscapePlayOverlayVisible] = useState(false);
  const [ambientVideoReady, setAmbientVideoReady] = useState(false);
  const [isHoveringControls, setIsHoveringControls] = useState(false);
  const [openMenu, setOpenMenu] = useState<OpenPlayerMenu>(null);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isAdjustingVolume, setIsAdjustingVolume] = useState(false);
  const [isLandscapeMode, setIsLandscapeMode] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    const orient = window.matchMedia('(orientation: landscape)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    return isLandscapePhoneViewport({
      orientationLandscape: orient,
      width: window.innerWidth,
      height: window.innerHeight,
      isCoarsePointer: coarse,
    });
  });

  const [qualityLevels, setQualityLevels] = useState<QualityLevelOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [hlsAudioTracks, setHlsAudioTracks] = useState<HlsAudioOption[]>([]);
  const [selectedHlsAudio, setSelectedHlsAudio] = useState<number>(0);

  const [selectedSubtitleIdx, setSelectedSubtitleIdx] = useState<number>(
    subtitlesEnabled ? 0 : -1
  );

  // Best-effort warmup ping to wake sleeping Render/free-tier scraper APIs
  useEffect(() => {
    warmupStreamProvidersOnce();
  }, []);

  // Orientation listener: hide ALL UI controls in phone landscape, restore smoothly in portrait
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const orientationMq = window.matchMedia('(orientation: landscape)');
    const pointerMq = window.matchMedia('(pointer: coarse)');

    const syncOrientation = () => {
      const nextLandscape = isLandscapePhoneViewport({
        orientationLandscape: orientationMq.matches,
        width: window.innerWidth,
        height: window.innerHeight,
        isCoarsePointer: pointerMq.matches,
      });
      setIsLandscapeMode(nextLandscape);
      if (nextLandscape) {
        setOpenMenu(null);
        setLandscapePlayOverlayVisible(false);
      } else {
        setLandscapePlayOverlayVisible(false);
        setControlsVisible(true);
      }
    };

    syncOrientation();
    orientationMq.addEventListener('change', syncOrientation);
    window.addEventListener('resize', syncOrientation);
    return () => {
      orientationMq.removeEventListener('change', syncOrientation);
      window.removeEventListener('resize', syncOrientation);
      if (landscapeTimerRef.current) {
        window.clearTimeout(landscapeTimerRef.current);
      }
    };
  }, []);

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

  // Reset initial resume state only when switching anime or episode
  useEffect(() => {
    setSkipFirstAttempt(false);
    initialTimeRef.current = initialTime;
    hasAppliedInitialSeekRef.current = false;
    lastReportedTimeRef.current = -1;
  }, [kitsuId, anilistId, malId, episodeNumber, initialTime]);

  // Preserve playback timestamp when toggling SUB/DUB or switching provider mid-episode
  useEffect(() => {
    setSkipFirstAttempt(false);
    const liveTime = videoRef.current?.currentTime ?? 0;
    if (liveTime >= 1) {
      initialTimeRef.current = liveTime;
      hasAppliedInitialSeekRef.current = false;
    }
  }, [audioMode, provider]);

  const showControlsTemporarily = useCallback(() => {
    if (isLandscapeMode) return;
    setControlsVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (
      shouldAutoHidePlayerControls({
        isPlaying,
        openMenu,
        isScrubbing: isScrubbing || isAdjustingVolume,
        isHoveringControls,
      })
    ) {
      idleTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, PLAYER_CONTROLS_HIDE_DELAY_MS);
    }
  }, [isLandscapeMode, isPlaying, openMenu, isScrubbing, isAdjustingVolume, isHoveringControls]);

  useEffect(() => {
    showControlsTemporarily();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [showControlsTemporarily]);

  // Resolve stream via backend Stremio / stream resolver
  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingStream(true);
    setResolutionError(null);
    setStream(null);
    setNativeVideoUrl(undefined);
    setAmbientVideoReady(false);
    setQualityLevels([]);
    setSelectedQuality(-1);
    setHlsAudioTracks([]);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    trackRefs.current = [];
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
          const englishCount = filterEnglishSubtitles(response.stream.subtitles).length;
          setStream(response.stream);
          setProviderStatuses(response.stream.providers ?? []);
          setSelectedSubtitleIdx(
            subtitlesEnabledRef.current && englishCount > 0 ? 0 : -1
          );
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
          // Selected source failed — once, retry with Auto so playback still starts.
          if (provider !== 'auto' && !skipFirstAttempt) {
            setProviderStatuses(response.providers);
            onNotifyRef.current?.(
              `${response.error.message} · switching to Auto…`
            );
            onProviderChange?.('auto');
            return;
          }
          setResolutionError(response.error);
          setProviderStatuses(response.providers);
          if (response.error.code === 'P2P_STREAM_UNSUPPORTED') {
            onNotifyRef.current?.(response.error.message);
          }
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

  // Attach native <video> or HLS.js to both foreground <video> and muted ambient backdrop <video>
  useEffect(() => {
    const video = videoRef.current;
    const ambientVideo = ambientVideoRef.current;
    if (!video || !stream || isP2PStream(stream)) {
      setNativeVideoUrl(undefined);
      setAmbientVideoReady(false);
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (hlsBgRef.current) {
      hlsBgRef.current.destroy();
      hlsBgRef.current = null;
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
      nativeFallbackUrlRef.current = plan.fallbackSrc ?? null;

      if (stream.providerId === 'acuanime') {
        video.crossOrigin = 'anonymous';
        if (ambientVideo) ambientVideo.crossOrigin = 'anonymous';
      } else {
        video.removeAttribute('crossorigin');
        ambientVideo?.removeAttribute('crossorigin');
      }

      if (ambientVideo) {
        ambientVideo.muted = true;
        ambientVideo.defaultMuted = true;
        ambientVideo.volume = 0;
      }

      const localProxyFlag = stream.useLocalProxy !== false;

      const createXhrSetup = () => (xhr: XMLHttpRequest, url: string) => {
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
      };

      if (plan.mode === 'hlsjs' && HlsModule) {
        const Hls = HlsModule;
        setNativeVideoUrl(undefined);
        let networkRetryCount = 0;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 60,
          xhrSetup: createXhrSetup(),
        });
        hls.subtitleDisplay = filterEnglishSubtitles(stream.subtitles).length === 0;
        hlsRef.current = hls;

        if (ambientVideo) {
          const bgHls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            startLevel: 0,
            capLevelToPlayerSize: true,
            backBufferLength: 30,
            xhrSetup: createXhrSetup(),
          });
          bgHls.subtitleDisplay = false;
          hlsBgRef.current = bgHls;
          bgHls.on(Hls.Events.MANIFEST_PARSED, () => {
            ambientVideo.muted = true;
            ambientVideo.volume = 0;
            if (video.currentTime > 0.25) {
              try {
                ambientVideo.currentTime = video.currentTime;
              } catch {
                // ignore pre-seek error
              }
            }
            if (!video.paused) {
              ambientVideo.play().catch(() => {});
            }
          });
          bgHls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal) {
              bgHls.destroy();
              if (hlsBgRef.current === bgHls) {
                hlsBgRef.current = null;
              }
            }
          });
          bgHls.loadSource(plan.src);
          bgHls.attachMedia(ambientVideo);
        }

        hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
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
                if (ambientVideo) ambientVideo.currentTime = targetStart;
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

        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (!data.fatal) return;

          const httpStatus = data.response?.code;
          if (
            httpStatus === 415 ||
            data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR
          ) {
            hls.destroy();
            hlsRef.current = null;
            hlsBgRef.current?.destroy();
            hlsBgRef.current = null;
            nativeFallbackUrlRef.current = null;
            setNativeVideoUrl(plan.fallbackSrc ?? plan.src);
            return;
          }

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCount < 2) {
            networkRetryCount += 1;
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            hls.destroy();
            hlsRef.current = null;
            hlsBgRef.current?.destroy();
            hlsBgRef.current = null;
            if (plan.fallbackSrc && canPlayNativeHls && isSafari) {
              const fallbackUrl = plan.fallbackSrc;
              nativeFallbackUrlRef.current = null;
              setNativeVideoUrl(fallbackUrl);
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
        message: error instanceof Error ? error.message : 'Could not initialize video playback.',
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
      if (hlsBgRef.current) {
        hlsBgRef.current.destroy();
        hlsBgRef.current = null;
      }
    };
  }, [stream, provider, skipFirstAttempt]);

  useEffect(() => {
    const video = videoRef.current;
    const ambientVideo = ambientVideoRef.current;
    if (!video || !nativeVideoUrl) return;
    if (ambientVideo) {
      ambientVideo.muted = true;
      ambientVideo.volume = 0;
    }
    video.play().catch(() => {
      setIsPlaying(false);
    });
  }, [nativeVideoUrl]);

  const syncTextTracks = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const selectedTrackEl =
      selectedSubtitleIdx >= 0 ? trackRefs.current[selectedSubtitleIdx] : null;
    const selectedNativeTrack = selectedTrackEl?.track ?? null;

    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      const tt = tracks[i];
      const targetMode: TextTrackMode =
        selectedNativeTrack && tt === selectedNativeTrack ? 'showing' : 'disabled';
      if (tt.mode !== targetMode) {
        tt.mode = targetMode;
      }
    }
  }, [selectedSubtitleIdx]);

  useEffect(() => {
    syncTextTracks();
    const video = videoRef.current;
    if (!video?.textTracks) return;
    const onAddTrack = () => syncTextTracks();
    video.textTracks.addEventListener('addtrack', onAddTrack);
    return () => {
      video.textTracks.removeEventListener('addtrack', onAddTrack);
    };
  }, [syncTextTracks, stream]);

  useEffect(() => {
    const video = videoRef.current;
    const ambient = ambientVideoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
    video.playbackRate = playbackRate;
    if (ambient) {
      ambient.muted = true;
      ambient.volume = 0;
      ambient.playbackRate = playbackRate;
    }
  }, [isMuted, volume, playbackRate]);

  const syncAmbientToMain = useCallback(
    (action: 'play' | 'pause' | 'seek' | 'timeupdate') => {
      const main = videoRef.current;
      const ambient = ambientVideoRef.current;
      if (!main || !ambient) return;
      ambient.muted = true;
      ambient.volume = 0;
      if (ambient.playbackRate !== main.playbackRate) {
        ambient.playbackRate = main.playbackRate;
      }

      if (action === 'play') {
        if (shouldCorrectAmbientDrift(main.currentTime, ambient.currentTime)) {
          try {
            ambient.currentTime = main.currentTime;
          } catch {
            // ignore seek prior to readyState
          }
        }
        ambient.play().catch(() => {});
      } else if (action === 'pause') {
        ambient.pause();
      } else if (action === 'seek') {
        try {
          ambient.currentTime = main.currentTime;
        } catch {
          // ignore
        }
      } else if (action === 'timeupdate') {
        if (shouldCorrectAmbientDrift(main.currentTime, ambient.currentTime)) {
          try {
            ambient.currentTime = main.currentTime;
          } catch {
            // ignore
          }
        }
        if (!main.paused && ambient.paused && ambient.readyState >= 2) {
          ambient.play().catch(() => {});
        } else if (main.paused && !ambient.paused) {
          ambient.pause();
        }
      }
    },
    []
  );

  const revealLandscapeOverlayBriefly = useCallback(() => {
    setLandscapePlayOverlayVisible(true);
    if (landscapeTimerRef.current) {
      window.clearTimeout(landscapeTimerRef.current);
    }
    landscapeTimerRef.current = window.setTimeout(() => {
      setLandscapePlayOverlayVisible(false);
    }, PLAYER_LANDSCAPE_OVERLAY_HIDE_DELAY_MS);
  }, []);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        mozFullScreenElement?: Element | null;
        msFullscreenElement?: Element | null;
      };
      const apiFs = Boolean(
        document.fullscreenElement ||
          doc.webkitFullscreenElement ||
          doc.mozFullScreenElement ||
          doc.msFullscreenElement
      );
      const cssFs = containerRef.current?.classList.contains('player-css-fullscreen') ?? false;
      setIsFullscreen(apiFs || cssFs);
    };
    const onWebkitBegin = () => setIsFullscreen(true);
    const onWebkitEnd = () => {
      const cssFs = containerRef.current?.classList.contains('player-css-fullscreen') ?? false;
      setIsFullscreen(cssFs);
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs as EventListener);
    const video = videoRef.current;
    video?.addEventListener('webkitbeginfullscreen', onWebkitBegin);
    video?.addEventListener('webkitendfullscreen', onWebkitEnd);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs as EventListener);
      video?.removeEventListener('webkitbeginfullscreen', onWebkitBegin);
      video?.removeEventListener('webkitendfullscreen', onWebkitEnd);
    };
  }, [stream]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    if (video.paused || video.ended) {
      video.play().catch(() => {});
      syncAmbientToMain('play');
    } else {
      video.pause();
      syncAmbientToMain('pause');
    }
    if (isLandscapeMode) {
      revealLandscapeOverlayBriefly();
    } else {
      showControlsTemporarily();
    }
  }, [isLandscapeMode, revealLandscapeOverlayBriefly, showControlsTemporarily, stream, syncAmbientToMain]);

  const seekToTime = useCallback(
    (targetSeconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const cap = duration || video.duration || 0;
      const clamped = Math.max(0, cap > 0 ? Math.min(cap, targetSeconds) : targetSeconds);
      video.currentTime = clamped;
      syncAmbientToMain('seek');
      setCurrentTime(clamped);
      showControlsTemporarily();
    },
    [duration, showControlsTemporarily, syncAmbientToMain]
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
    const video = videoRef.current as HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
      webkitExitFullscreen?: () => void;
      webkitDisplayingFullscreen?: boolean;
    };
    if (!el) return;

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
      mozCancelFullScreen?: () => Promise<void> | void;
      msExitFullscreen?: () => Promise<void> | void;
    };
    const isApiFullscreen = Boolean(
      document.fullscreenElement ||
        doc.webkitFullscreenElement ||
        (video && video.webkitDisplayingFullscreen)
    );
    const isCssFullscreen = el.classList.contains('player-css-fullscreen');

    if (isApiFullscreen || isCssFullscreen) {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (doc.mozCancelFullScreen) {
          await doc.mozCancelFullScreen();
        } else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        } else if (video?.webkitDisplayingFullscreen && video.webkitExitFullscreen) {
          video.webkitExitFullscreen();
        }
      } catch {
        /* fall through to CSS exit */
      }
      el.classList.remove('player-css-fullscreen');
      document.body.classList.remove('player-fs-lock');
      setIsFullscreen(false);
      showControlsTemporarily();
      return;
    }

    let entered = false;
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        entered = true;
      }
    } catch {
      /* try next */
    }
    if (!entered) {
      const anyEl = el as HTMLElement & {
        webkitRequestFullscreen?: () => void;
        webkitRequestFullScreen?: () => void;
        mozRequestFullScreen?: () => void;
        msRequestFullscreen?: () => void;
      };
      try {
        if (anyEl.webkitRequestFullscreen) {
          anyEl.webkitRequestFullscreen();
          entered = true;
        } else if (anyEl.webkitRequestFullScreen) {
          anyEl.webkitRequestFullScreen();
          entered = true;
        } else if (anyEl.mozRequestFullScreen) {
          anyEl.mozRequestFullScreen();
          entered = true;
        } else if (anyEl.msRequestFullscreen) {
          anyEl.msRequestFullscreen();
          entered = true;
        }
      } catch {
        /* try next */
      }
    }
    if (!entered && video?.webkitEnterFullscreen) {
      try {
        video.webkitEnterFullscreen();
        entered = true;
      } catch {
        /* CSS fallback */
      }
    }
    if (!entered) {
      el.classList.add('player-css-fullscreen');
      document.body.classList.add('player-fs-lock');
      setIsFullscreen(true);
    }
    showControlsTemporarily();
  }, [showControlsTemporarily]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIsMuted(false);
        setVolume((v) => Math.min(1, Number((v + 0.1).toFixed(2))));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => Math.max(0, Number((v - 0.1).toFixed(2))));
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === 'Escape') {
        if (openMenu) {
          setOpenMenu(null);
        } else if (
          containerRef.current?.classList.contains('player-css-fullscreen') ||
          document.fullscreenElement
        ) {
          e.preventDefault();
          void toggleFullscreen();
        } else if (onBack) {
          onBack();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekRelative, seekStepSeconds, toggleFullscreen, openMenu, onBack]);

  const computePercentFromPointer = (
    el: HTMLDivElement | null,
    clientX: number
  ): number => {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleScrubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    const pct = computePercentFromPointer(scrubberRef.current, e.clientX);
    if (duration > 0) {
      seekToTime(pct * duration);
    }
  };

  const handleScrubPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pct = computePercentFromPointer(scrubberRef.current, e.clientX);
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

  const handleVolumePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsAdjustingVolume(true);
    const pct = computePercentFromPointer(volumeBarRef.current, e.clientX);
    setVolume(Number(pct.toFixed(2)));
    setIsMuted(pct === 0);
    showControlsTemporarily();
  };

  const handleVolumePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isAdjustingVolume) return;
    const pct = computePercentFromPointer(volumeBarRef.current, e.clientX);
    setVolume(Number(pct.toFixed(2)));
    setIsMuted(pct === 0);
  };

  const handleVolumePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsAdjustingVolume(false);
  };

  const handleQualityChange = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    const label =
      levelIndex === -1
        ? 'Auto'
        : qualityLevels.find((q) => q.index === levelIndex)?.label ?? 'Auto';
    onNotify?.(`Quality set to ${label}`);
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
    if (provider !== 'auto' && onProviderChange) {
      onProviderChange('auto');
      setSkipFirstAttempt(true);
    } else if (!skipFirstAttempt) {
      setSkipFirstAttempt(true);
      setRetryNonce((n) => n + 1);
    } else if (onProviderChange) {
      onProviderChange('fallback');
    } else {
      setRetryNonce((n) => n + 1);
    }
  };

  const selectManualProvider = (nextProvider: StreamProviderId) => {
    setOpenMenu(null);
    setResolutionError(null);
    if (onProviderChange) {
      onProviderChange(nextProvider);
    } else {
      setRetryNonce((n) => n + 1);
    }
  };

  const handleAirPlayAction = () => {
    const vid = videoRef.current as
      | (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void })
      | null;
    if (vid?.webkitShowPlaybackTargetPicker) {
      try {
        vid.webkitShowPlaybackTargetPicker();
      } catch {
        // Fallback to stream & cast menu
      }
    }
    setOpenMenu((m) => (m === 'airplay' ? null : 'airplay'));
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const displayedVolumePct = isMuted ? 0 : Math.round(volume * 100);

  const activeSkip = findActiveSkip(
    skipIntervals,
    currentTime,
    skippedSegmentsRef.current
  );

  const providerIntroActive =
    !activeSkip &&
    Boolean(stream?.intro) &&
    currentTime >= (stream?.intro?.start ?? 0) &&
    currentTime < (stream?.intro?.end ?? 0);

  const showSkipButton = Boolean(activeSkip) || providerIntroActive;
  const skipButtonLabel = activeSkip
    ? labelForSkipType(activeSkip.type)
    : 'Skip Intro';
  const skipTargetEnd = activeSkip
    ? activeSkip.end
    : (stream?.intro?.end ?? 0);

  const proxiedSubtitles = useMemo(() => {
    const rawSubs = stream?.subtitles;
    if (!stream || !Array.isArray(rawSubs) || rawSubs.length === 0) return [];
    const useLocal = stream.useLocalProxy !== false && !stream.alreadyProxied;
    const filtered = filterEnglishSubtitles(rawSubs).filter(
      (sub) => sub.format === 'vtt' || sub.format === 'srt' || !sub.format
    );
    return filtered.map((sub, idx) => ({
      ...sub,
      id: sub.id ?? `sub-${idx}`,
      idx,
      url: buildProxiedSubtitleUrl(sub.url, stream.headers, useLocal),
      lang: sub.lang || 'English',
      label:
        sub.label ||
        (filtered.length > 1 ? `English ${idx + 1}` : 'English'),
    }));
  }, [stream]);

  // In landscape phone orientation ALL regular UI chrome fades completely to opacity 0
  const showUi =
    !isLandscapeMode &&
    (controlsVisible || !isPlaying || Boolean(resolutionError) || openMenu !== null);

  const handleBackdropTap = () => {
    if (isLandscapeMode) {
      const next = resolveLandscapeScreenTap(landscapePlayOverlayVisible);
      if (next.nextOverlayVisible) {
        revealLandscapeOverlayBriefly();
      } else {
        if (landscapeTimerRef.current) {
          window.clearTimeout(landscapeTimerRef.current);
          landscapeTimerRef.current = null;
        }
        setLandscapePlayOverlayVisible(false);
      }
      return;
    }

    if (openMenu) {
      setOpenMenu(null);
      showControlsTemporarily();
      return;
    }

    const action = resolveScreenTapAction(controlsVisible);
    if (action === 'reveal') {
      showControlsTemporarily();
      return;
    }
    if (stream) {
      togglePlay();
    } else {
      showControlsTemporarily();
    }
  };

  return (
    <div
      ref={containerRef}
      data-landscape={isLandscapeMode ? 'true' : 'false'}
      data-ui-visible={showUi ? 'true' : 'false'}
      data-landscape-play-visible={
        isLandscapeMode && landscapePlayOverlayVisible ? 'true' : 'false'
      }
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && !isLandscapeMode) {
          showControlsTemporarily();
        }
      }}
      onPointerDown={() => {
        if (!isLandscapeMode && controlsVisible) {
          showControlsTemporarily();
        }
      }}
      onMouseLeave={() => {
        if (
          shouldAutoHidePlayerControls({
            isPlaying,
            openMenu,
            isScrubbing: isScrubbing || isAdjustingVolume,
            isHoveringControls: false,
          })
        ) {
          setControlsVisible(false);
        }
      }}
      aria-label={`Video Player: ${title} Episode ${episodeNumber}`}
      className={`player-dark-scope group fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden bg-zinc-950 text-white select-none ${
        isFullscreen ? 'is-fullscreen' : ''
      } ${className}`}
    >
      {/* 1. Ambient Blurred Video & Poster Backdrop (z-0, eliminates top/bottom black bars in portrait) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden transition-opacity duration-500 ${
          isLandscapeMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {posterUrl && (
          <img
            src={posterUrl}
            alt=""
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-3xl saturate-150"
          />
        )}
        <video
          ref={ambientVideoRef}
          src={nativeVideoUrl}
          poster={posterUrl}
          muted
          playsInline
          tabIndex={-1}
          aria-hidden="true"
          onLoadedData={() => setAmbientVideoReady(true)}
          onPlaying={() => setAmbientVideoReady(true)}
          className={`pointer-events-none absolute inset-0 z-0 h-full w-full scale-110 object-cover blur-3xl saturate-150 transition-opacity duration-500 ${
            ambientVideoReady ? 'opacity-60' : 'opacity-0'
          }`}
        />
      </div>

      {/* 2. Main Video (Foreground, relative z-10 — centered crisp portrait with drop-shadow, edge-to-edge cover in landscape) */}
      <div
        onClick={handleBackdropTap}
        className={
          isLandscapeMode
            ? 'fixed inset-0 z-10 flex h-[100dvh] w-full items-center justify-center'
            : 'relative z-10 flex h-full w-full items-center justify-center'
        }
      >
        <motion.div
          initial={false}
          animate={{ scale: isLandscapeMode ? 1 : isPlaying ? 1 : 0.985 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className={
            isLandscapeMode
              ? 'h-[100dvh] w-full'
              : 'flex w-full items-center justify-center'
          }
        >
          <VideoPlayer
            ref={videoRef}
            videoUrl={nativeVideoUrl}
            subtitles={proxiedSubtitles}
            controls={false}
            defaultSubtitlesEnabled={subtitlesEnabled}
            crossOrigin={stream?.providerId === 'acuanime' ? 'anonymous' : undefined}
            useSubtitleProxy={
              stream?.providerId !== 'acuanime' &&
              !stream?.alreadyProxied &&
              stream?.useLocalProxy !== false
            }
            onTrackRef={(idx, el) => {
              trackRefs.current[idx] = el;
            }}
            onTrackLoad={syncTextTracks}
            poster={posterUrl}
            playsInline
            onPlay={() => {
              setIsPlaying(true);
              setIsBuffering(false);
              syncAmbientToMain('play');
            }}
            onPause={(e) => {
              setIsPlaying(false);
              syncAmbientToMain('pause');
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
            onWaiting={() => {
              setIsBuffering(true);
              ambientVideoRef.current?.pause();
            }}
            onPlaying={() => {
              setIsBuffering(false);
              syncAmbientToMain('play');
            }}
            onRateChange={() => {
              if (ambientVideoRef.current && videoRef.current) {
                ambientVideoRef.current.playbackRate = videoRef.current.playbackRate;
              }
            }}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              const validDur =
                Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
              if (validDur > 0) {
                setDuration(validDur);
              }
              const targetStart = initialTimeRef.current;
              if (!hasAppliedInitialSeekRef.current && targetStart >= 1) {
                if (validDur === 0 || targetStart < validDur - 2) {
                  hasAppliedInitialSeekRef.current = true;
                  const clamped =
                    validDur > 0 ? Math.min(targetStart, Math.max(0, validDur - 2)) : targetStart;
                  try {
                    vid.currentTime = clamped;
                    syncAmbientToMain('seek');
                    setCurrentTime(clamped);
                  } catch {
                    hasAppliedInitialSeekRef.current = false;
                  }
                } else {
                  hasAppliedInitialSeekRef.current = true;
                }
              }
              syncTextTracks();
            }}
            onTimeUpdate={(e) => {
              const vid = e.currentTarget;
              const tNow = vid.currentTime;
              setCurrentTime(tNow);
              syncAmbientToMain('timeupdate');
              const validDur =
                Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
              if (validDur > 0) {
                setDuration(validDur);
              }
              const pct = validDur > 0 ? Math.round((tNow / validDur) * 100) : 0;
              if (
                tNow >= 0.5 &&
                (lastReportedTimeRef.current < 0 ||
                  Math.abs(tNow - lastReportedTimeRef.current) >= 2)
              ) {
                lastReportedTimeRef.current = tNow;
                onTimeProgress?.(pct, tNow, validDur);
              }
              if (vid.buffered.length > 0) {
                setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
              }

              if (autoSkipEnabledRef.current && skipIntervals.length > 0) {
                const hit = findActiveSkip(
                  skipIntervals,
                  tNow,
                  skippedSegmentsRef.current
                );
                if (hit && tNow >= hit.start) {
                  const key = `${hit.type}:${hit.start}:${hit.end}`;
                  skippedSegmentsRef.current.add(key);
                  try {
                    vid.currentTime = hit.end;
                    syncAmbientToMain('seek');
                    setCurrentTime(hit.end);
                  } catch {
                    // Ignore seek errors mid-buffer
                  }
                }
              } else if (
                autoSkipEnabledRef.current &&
                stream?.intro &&
                tNow >= stream.intro.start &&
                tNow < stream.intro.end
              ) {
                const key = `provider-intro:${stream.intro.start}:${stream.intro.end}`;
                if (!skippedSegmentsRef.current.has(key)) {
                  skippedSegmentsRef.current.add(key);
                  try {
                    vid.currentTime = stream.intro.end;
                    syncAmbientToMain('seek');
                    setCurrentTime(stream.intro.end);
                  } catch {
                    // ignore
                  }
                }
              }
            }}
            onSeeked={(e) => {
              const vid = e.currentTarget;
              setCurrentTime(vid.currentTime);
              syncAmbientToMain('seek');
              if (vid.currentTime >= 0.5) {
                const validDur =
                  Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
                const pct =
                  validDur > 0 ? Math.round((vid.currentTime / validDur) * 100) : 0;
                lastReportedTimeRef.current = vid.currentTime;
                onTimeProgress?.(pct, vid.currentTime, validDur);
              }
            }}
            onEnded={(e) => {
              const vid = e.currentTarget;
              const validDur =
                Number.isFinite(vid.duration) && vid.duration > 0
                  ? vid.duration
                  : duration;
              setIsPlaying(false);
              syncAmbientToMain('pause');
              onTimeProgress?.(100, validDur, validDur);
              if (autoplayNext) {
                onNextEpisode?.();
              }
            }}
            onError={(e) => {
              const vid = e.currentTarget;
              if (nativeFallbackUrlRef.current) {
                const fallbackUrl = nativeFallbackUrlRef.current;
                nativeFallbackUrlRef.current = null;
                if (stream?.providerId === 'acuanime') {
                  vid.crossOrigin = 'anonymous';
                } else {
                  vid.removeAttribute('crossorigin');
                }
                setNativeVideoUrl(fallbackUrl);
                return;
              }
              if (
                stream?.providerId === 'torrentio' &&
                stream.magnetUrl &&
                bitplayRefreshRef.current < 2
              ) {
                bitplayRefreshRef.current += 1;
                setIsLoadingStream(true);
                setResolutionError(null);
                resolveStreamClient({
                  kitsuId,
                  anilistId,
                  tmdbId,
                  title,
                  episode: episodeNumber,
                  preferDub: audioMode === 'DUB',
                  provider: 'torrentio',
                  pinnedUpstream: stream.magnetUrl,
                })
                  .then((response) => {
                    if (
                      response.ok &&
                      (hasValidStreamUrl(response.stream.m3u8Url) ||
                        hasValidStreamUrl(response.stream.videoUrl))
                    ) {
                      setStream(response.stream);
                    } else {
                      setResolutionError({
                        name: 'StreamResolutionError',
                        code: 'UPSTREAM_ERROR',
                        message:
                          'BitPlay session expired and could not be refreshed — try another source.',
                        attemptedProviders: ['torrentio'],
                        canRetrySkipFirst: false,
                        details: {},
                      });
                    }
                  })
                  .catch(() => {
                    setResolutionError({
                      name: 'StreamResolutionError',
                      code: 'UPSTREAM_ERROR',
                      message:
                        'BitPlay session expired and could not be refreshed — try another source.',
                      attemptedProviders: ['torrentio'],
                      canRetrySkipFirst: false,
                      details: {},
                    });
                  })
                  .finally(() => setIsLoadingStream(false));
                return;
              }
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
            className={
              isLandscapeMode
                ? 'h-[100dvh] w-full bg-transparent object-cover'
                : 'w-full max-h-[80vh] bg-transparent object-contain drop-shadow-[0_24px_60px_rgba(0,0,0,0.65)]'
            }
          />
        </motion.div>
      </div>

      {/* Landscape Brief Play/Pause Tap Overlay */}
      <motion.div
        aria-hidden={!isLandscapeMode || !landscapePlayOverlayVisible}
        initial={false}
        animate={{ opacity: isLandscapeMode && landscapePlayOverlayVisible ? 1 : 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className={`fixed inset-0 z-30 flex items-center justify-center ${
          isLandscapeMode && landscapePlayOverlayVisible
            ? 'pointer-events-auto'
            : 'pointer-events-none'
        }`}
        onClick={handleBackdropTap}
      >
        <button
          type="button"
          tabIndex={isLandscapeMode && landscapePlayOverlayVisible ? 0 : -1}
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
        >
          {isPlaying ? (
            <Pause className="h-9 w-9 fill-white text-white" />
          ) : (
            <Play className="ml-1 h-9 w-9 fill-white text-white" />
          )}
        </button>
      </motion.div>

      {/* Smooth transparent-to-dark bottom & subtle top scrim (z-20 above video, fades to 0 after 3s idle or in landscape) */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{ opacity: showUi ? 1 : 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none fixed inset-0 z-20"
      >
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/40 to-transparent" />
        <div className="apple-tv-in-depth-blur absolute inset-x-0 top-[46%] bottom-0" />
        <div className="absolute inset-x-0 top-[42%] bottom-0 bg-gradient-to-b from-transparent via-black/55 to-black/90" />
      </motion.div>

      {/* Loading / Buffering Spinner */}
      {(isLoadingStream || isBuffering) && !resolutionError && (
        <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/25 border-t-white" />
        </div>
      )}

      {/* Playback Error Overlay (compact upper-middle card so bottom controls stay accessible) */}
      {resolutionError && !isLoadingStream && !isLandscapeMode && (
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

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleTryAnotherSource}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black transition-transform hover:scale-[1.02] active:scale-95"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try next mirror</span>
              </button>

              <button
                type="button"
                onClick={() => selectManualProvider('fallback')}
                className="liquid-glass inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
              >
                Fallback HLS
              </button>
            </div>

            {onProviderChange && (
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  Manual Source Switcher
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(['animee', 'acuanime', 'stremio', 'torrentio', 'fallback'] as const).map(
                    (pid) => {
                      const statusItem = providerStatuses.find((s) => s.id === pid);
                      const label =
                        pid === 'animee'
                          ? 'Animee'
                          : pid === 'acuanime'
                          ? 'AcuAnime'
                          : pid === 'stremio'
                          ? 'PenguPlay'
                          : pid === 'torrentio'
                          ? 'Torrentio'
                          : 'Fallback HLS';
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => selectManualProvider(pid)}
                          className={`min-h-[36px] rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors ${
                            provider === pid
                              ? 'bg-[#0A84FF] text-white'
                              : 'bg-white/10 text-white/80 hover:bg-white/20'
                          }`}
                        >
                          {label}
                          {statusItem && !statusItem.configured ? ' (Unset)' : ''}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1. Top UI: Subtle top-left Chevron Down + Centered white drag-handle pill */}
      <motion.div
        initial={false}
        animate={{ opacity: showUi ? 1 : 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setIsHoveringControls(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setIsHoveringControls(false);
        }}
        className={`absolute inset-x-0 top-0 z-50 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 ${
          showUi ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => onBack?.()}
          aria-label={backLabel}
          className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:text-white active:scale-95"
        >
          <ChevronDown className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => onBack?.()}
          aria-label="Minimize player"
          className="flex h-8 items-center justify-center px-6"
        >
          <span className="h-[5px] w-10 rounded-full bg-white/45 transition-colors hover:bg-white/75" />
        </button>

        <div className="h-11 w-11" aria-hidden="true" />
      </motion.div>

      {/* Bottom 1-to-1 Apple Music Control Stack */}
      <motion.div
        initial={false}
        animate={{ opacity: showUi ? 1 : 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setIsHoveringControls(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setIsHoveringControls(false);
        }}
        className={`absolute inset-x-0 bottom-0 z-30 pb-[max(1.5rem,env(safe-area-inset-bottom))] ${
          showUi ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="mx-auto w-full max-w-xl px-7 sm:px-8">
          {/* Optional contextual Skip Intro pill sitting cleanly above Track Info */}
          {showSkipButton && !resolutionError && (
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (activeSkip) {
                    const key = `${activeSkip.type}:${activeSkip.start}:${activeSkip.end}`;
                    skippedSegmentsRef.current.add(key);
                  } else if (stream?.intro) {
                    const key = `provider-intro:${stream.intro.start}:${stream.intro.end}`;
                    skippedSegmentsRef.current.add(key);
                  }
                  seekToTime(skipTargetEnd);
                  onNotify?.(skipButtonLabel);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xl transition-transform hover:scale-105 active:scale-95"
              >
                <span>{skipButtonLabel}</span>
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* 2. Track Info: Title + [E] Badge + Episode Subtitle on Left · Outline Star + Three Dots on Right */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[23px] leading-tight font-bold tracking-tight text-white sm:text-[24px]">
                  {title}
                </h1>
                <span
                  aria-label="Episode badge"
                  className="inline-flex h-[15px] min-w-[15px] shrink-0 items-center justify-center rounded-[3px] bg-white/75 px-1 text-[9.5px] leading-none font-black text-black"
                >
                  E
                </span>
              </div>
              <p className="mt-0.5 truncate text-[17px] leading-snug font-normal text-white/65 sm:text-[18px]">
                {episodeLabel}
              </p>
            </div>

            <div className="relative flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleFavorite?.()}
                aria-label={isFavorite ? `Remove ${title} from favorites` : `Favorite ${title}`}
                aria-pressed={isFavorite}
                className="flex h-11 w-11 items-center justify-center text-white/90 transition-transform hover:scale-105 hover:text-white active:scale-95"
              >
                <Star
                  strokeWidth={1.9}
                  className={`h-[25px] w-[25px] transition-colors ${
                    isFavorite ? 'fill-white text-white' : 'text-white/90'
                  }`}
                />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
                  aria-label="More playback options"
                  aria-expanded={openMenu === 'more'}
                  className="flex h-11 w-11 items-center justify-center text-white/90 transition-transform hover:scale-105 hover:text-white active:scale-95"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
                    <MoreHorizontal className="h-[18px] w-[18px] text-white" />
                  </span>
                </button>

                  {openMenu === 'more' && (
                    <div className="liquid-glass-surface absolute right-0 bottom-13 z-50 w-56 overflow-hidden rounded-2xl py-1.5 text-sm text-white shadow-2xl">
                      {onToggleWatched && (
                        <button
                          type="button"
                          onClick={() => {
                            onToggleWatched();
                            setOpenMenu(null);
                          }}
                          className="flex min-h-[44px] w-full items-center justify-between px-4 text-left font-medium hover:bg-white/10"
                        >
                          <span>{isWatched ? 'Watched' : 'Mark as Watched'}</span>
                          <CheckCircle2
                            className={`h-4 w-4 ${
                              isWatched ? 'text-[#0A84FF]' : 'text-white/60'
                            }`}
                          />
                        </button>
                      )}

                      {onAudioModeChange && (
                        <button
                          type="button"
                          onClick={() => {
                            onAudioModeChange(audioMode === 'SUB' ? 'DUB' : 'SUB');
                            setOpenMenu(null);
                          }}
                          className="flex min-h-[44px] w-full items-center justify-between px-4 text-left font-medium hover:bg-white/10"
                        >
                          <span>Switch Audio ({audioMode === 'SUB' ? 'DUB' : 'SUB'})</span>
                          <span className="text-xs font-semibold text-white/60">
                            {audioMode}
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
                          className="flex min-h-[44px] w-full items-center justify-between px-4 text-left font-medium hover:bg-white/10"
                        >
                          <span>View Series Details</span>
                          <Info className="h-4 w-4 text-white/65" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setOpenMenu('settings')}
                        className="flex min-h-[44px] w-full items-center justify-between px-4 text-left font-medium hover:bg-white/10"
                      >
                        <span>Stream &amp; Quality</span>
                        <Settings className="h-4 w-4 text-white/65" />
                      </button>
                    </div>
                  )}

                  {openMenu === 'settings' && (
                    <div className="liquid-glass-surface absolute right-0 bottom-13 z-50 max-h-[60vh] w-68 space-y-3 overflow-y-auto rounded-2xl p-3.5 text-xs text-white shadow-2xl">
                      <div>
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50">
                          Quality
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {qualityLevels.length > 0 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleQualityChange(-1)}
                                className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                                  selectedQuality === -1
                                    ? 'bg-[#0A84FF] text-white'
                                    : 'bg-white/10 text-gray-200 hover:bg-white/20'
                                }`}
                              >
                                Auto
                              </button>
                              {qualityLevels.map((lvl) => (
                                <button
                                  key={lvl.index}
                                  type="button"
                                  onClick={() => handleQualityChange(lvl.index)}
                                  className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                                    selectedQuality === lvl.index
                                      ? 'bg-[#0A84FF] text-white'
                                      : 'bg-white/10 text-gray-200 hover:bg-white/20'
                                  }`}
                                >
                                  {lvl.label}
                                </button>
                              ))}
                            </>
                          ) : (
                            <span className="rounded-lg bg-[#0A84FF] px-2.5 py-1.5 font-semibold text-white">
                              Auto
                            </span>
                          )}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50">
                          Playback Speed
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {SPEED_OPTIONS.map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => {
                                setPlaybackRate(spd);
                                setOpenMenu(null);
                              }}
                              className={`rounded-lg px-2 py-1.5 font-semibold ${
                                playbackRate === spd
                                  ? 'bg-[#0A84FF] text-white'
                                  : 'bg-white/10 text-gray-200 hover:bg-white/20'
                              }`}
                            >
                              {spd}x
                            </button>
                          ))}
                        </div>
                      </div>

                      {hlsAudioTracks.length > 1 && (
                        <div>
                          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50">
                            Audio Track
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {hlsAudioTracks.map((tr) => (
                              <button
                                key={tr.index}
                                type="button"
                                onClick={() => handleAudioTrackChange(tr.index)}
                                className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                                  selectedHlsAudio === tr.index
                                    ? 'bg-[#0A84FF] text-white'
                                    : 'bg-white/10 text-gray-200 hover:bg-white/20'
                                }`}
                              >
                                {tr.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50">
                          Source Switcher
                        </p>
                        <div className="grid grid-cols-1 gap-1">
                          {STREAM_PROVIDER_OPTIONS.map((opt) => {
                            const statusItem = providerStatuses.find((s) => s.id === opt.id);
                            const isActive = provider === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => selectManualProvider(opt.id)}
                                className={`flex min-h-[36px] items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-semibold ${
                                  isActive
                                    ? 'bg-[#0A84FF] text-white'
                                    : 'bg-white/10 text-gray-200 hover:bg-white/20'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {statusItem && !statusItem.configured && (
                                  <span className="text-[10px] text-white/60">Env unset</span>
                                )}
                                {isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Progress Bar & Times */}
            <div className="mt-4">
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
                className="group/scrubber relative flex h-6 cursor-pointer items-center touch-none"
              >
                {hoverPercent !== null && duration > 0 && (
                  <div
                    style={{ left: `${hoverPercent * 100}%` }}
                    className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-black/85 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow"
                  >
                    {formatPlayerClock(hoverPercent * duration)}
                  </div>
                )}

                <div className="relative h-[6px] w-full overflow-hidden rounded-full bg-white/22 transition-[height] duration-150 group-hover/scrubber:h-2">
                  <div
                    style={{ width: `${bufferedPct}%` }}
                    className="absolute inset-y-0 left-0 rounded-full bg-white/25"
                  />
                  <div
                    style={{
                      width: `${progressPct}%`,
                      minWidth: currentTime > 0 ? '4px' : '0px',
                    }}
                    className="absolute inset-y-0 left-0 rounded-full bg-white/85"
                  />
                </div>
              </div>

              <div className="mt-0.5 flex items-center justify-between text-xs font-medium tabular-nums text-white/55">
                <span>{formatPlayerClock(currentTime)}</span>

                <button
                  type="button"
                  onClick={() => onAudioModeChange?.(audioMode === 'SUB' ? 'DUB' : 'SUB')}
                  aria-label={`Audio language ${audioMode}, tap to switch`}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded px-1.5 text-[11px] font-semibold tracking-wide text-white/65 transition-colors hover:text-white"
                >
                  <span aria-hidden="true" className="text-[10px] opacity-85">
                    ◖◗
                  </span>
                  <span>{audioMode}</span>
                </button>

                <span>{formatRemainingClock(currentTime, duration)}</span>
              </div>
            </div>

            {/* 4. Main Playback Controls (No circular backgrounds — solid white SVG icons) */}
            <div className="mt-5 flex items-center justify-center gap-12 sm:gap-16">
              <button
                type="button"
                onClick={() => seekRelative(-seekStepSeconds)}
                aria-label={`Rewind ${seekStepSeconds} seconds`}
                className="flex h-14 w-14 items-center justify-center text-white transition-transform hover:scale-110 active:scale-90"
              >
                <Rewind className="h-9 w-9 fill-white text-white" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-16 w-16 items-center justify-center text-white transition-transform hover:scale-110 active:scale-90"
              >
                {isPlaying ? (
                  <Pause className="h-11 w-11 fill-white text-white" />
                ) : (
                  <Play className="ml-1 h-11 w-11 fill-white text-white" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekRelative(seekStepSeconds)}
                aria-label={`Forward ${seekStepSeconds} seconds`}
                className="flex h-14 w-14 items-center justify-center text-white transition-transform hover:scale-110 active:scale-90"
              >
                <FastForward className="h-9 w-9 fill-white text-white" />
              </button>
            </div>

            {/* 5. Full-width Volume Slider with left and right speaker icons */}
            <div className="mt-7 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="flex h-8 w-8 shrink-0 items-center justify-center text-white/55 transition-colors hover:text-white"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume1 className="h-4 w-4" />
                )}
              </button>

              <div
                ref={volumeBarRef}
                role="slider"
                tabIndex={0}
                aria-label="Volume"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={displayedVolumePct}
                onPointerDown={handleVolumePointerDown}
                onPointerMove={handleVolumePointerMove}
                onPointerUp={handleVolumePointerUp}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    setIsMuted(false);
                    setVolume((v) => Math.min(1, Number((v + 0.1).toFixed(2))));
                  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    setVolume((v) => Math.max(0, Number((v - 0.1).toFixed(2))));
                  }
                }}
                className="relative flex h-6 flex-1 cursor-pointer items-center touch-none"
              >
                <div className="relative h-[6px] w-full overflow-hidden rounded-full bg-white/22">
                  <div
                    style={{ width: `${displayedVolumePct}%` }}
                    className="absolute inset-y-0 left-0 rounded-full bg-white/80"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsMuted(false);
                  setVolume((v) => Math.min(1, Number((v + 0.15).toFixed(2))));
                }}
                aria-label="Increase volume"
                className="flex h-8 w-8 shrink-0 items-center justify-center text-white/55 transition-colors hover:text-white"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>

            {/* 6. Bottom Action Row (Spaced evenly: Subtitle Bubble · AirPlay/Cast · Up Next/Episode List) */}
            <div className="mt-5 flex items-center justify-around">
              {/* Left: Subtitle / Lyrics icon (message bubble) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'cc' ? null : 'cc'))}
                  aria-label="Subtitles and captions"
                  aria-expanded={openMenu === 'cc'}
                  className={`flex h-11 w-11 items-center justify-center transition-transform hover:scale-105 active:scale-95 ${
                    selectedSubtitleIdx >= 0 ? 'text-white' : 'text-white/55 hover:text-white'
                  }`}
                >
                  <LyricsQuotesBubbleIcon className="h-6 w-6" />
                </button>

                {openMenu === 'cc' && (
                  <div className="liquid-glass-surface absolute bottom-13 left-0 z-50 max-h-72 w-60 overflow-y-auto rounded-2xl p-2 text-xs text-white shadow-2xl">
                    <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50">
                      Subtitles
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubtitleIdx(-1);
                        setOpenMenu(null);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-2.5 text-left font-medium hover:bg-white/10"
                    >
                      <span>Off</span>
                      {selectedSubtitleIdx === -1 && <Check className="h-3.5 w-3.5 text-[#0A84FF]" />}
                    </button>
                    {proxiedSubtitles.map((track) => (
                      <button
                        key={track.id ?? track.idx}
                        type="button"
                        onClick={() => {
                          setSelectedSubtitleIdx(track.idx);
                          setOpenMenu(null);
                        }}
                        className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-2.5 text-left font-medium hover:bg-white/10"
                      >
                        <span className="truncate">{track.label}</span>
                        {selectedSubtitleIdx === track.idx && (
                          <Check className="h-3.5 w-3.5 text-[#0A84FF]" />
                        )}
                      </button>
                    ))}
                    {proxiedSubtitles.length === 0 && (
                      <p className="px-2.5 py-1.5 text-[11px] text-white/45">
                        No English tracks on this source
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Center: AirPlay / Cast icon (circle with triangle) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={handleAirPlayAction}
                  aria-label="AirPlay and stream output"
                  aria-expanded={openMenu === 'airplay'}
                  className="flex h-11 w-11 items-center justify-center text-white/65 transition-transform hover:scale-105 hover:text-white active:scale-95"
                >
                  <AppleAirPlayAudioIcon className="h-6 w-6" />
                </button>

                {openMenu === 'airplay' && (
                  <div className="liquid-glass-surface absolute bottom-13 left-1/2 z-50 w-60 -translate-x-1/2 space-y-2 rounded-2xl p-3 text-xs text-white shadow-2xl">
                    <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
                      Playback Output &amp; Source
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        void toggleFullscreen();
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl bg-white/10 px-3 font-medium hover:bg-white/20"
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
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl bg-white/10 px-3 font-medium hover:bg-white/20"
                    >
                      <span>Source &amp; Quality ({stream?.providerName || provider})</span>
                      <Settings className="h-4 w-4 text-white/75" />
                    </button>
                  </div>
                )}
              </div>

              {/* Right: Up Next / Episode List icon (list with lines) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'upnext' ? null : 'upnext'))}
                  aria-label="Up Next and Episodes"
                  aria-expanded={openMenu === 'upnext'}
                  className="flex h-11 w-11 items-center justify-center text-white/65 transition-transform hover:scale-105 hover:text-white active:scale-95"
                >
                  <AppleUpNextListIcon className="h-6 w-6" showAutoplayBadge={autoplayNext} />
                </button>

                {openMenu === 'upnext' && (
                  <div className="liquid-glass-surface absolute right-0 bottom-13 z-50 max-h-72 w-72 overflow-y-auto rounded-2xl p-2 text-xs text-white shadow-2xl">
                    {onNextEpisode && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          onNextEpisode();
                        }}
                        className="mb-1.5 flex min-h-[42px] w-full items-center justify-between rounded-xl bg-white px-3 text-left font-semibold text-black transition-transform active:scale-98"
                      >
                        <span>{nextEpisodeLabel || 'Play Next Episode'}</span>
                        <SkipForward className="h-4 w-4 fill-current" />
                      </button>
                    )}

                    <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50">
                      Up Next · Episodes ({episodes.length})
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
                          className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left transition-colors ${
                            active
                              ? 'bg-white/20 font-semibold text-white'
                              : 'text-white/85 hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate">
                            EP {ep.number} · {ep.title}
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#0A84FF]" />}
                        </button>
                      );
                    })}

                    {episodes.length === 0 && (
                      <p className="px-2.5 py-2 text-[11px] text-white/55">
                        Single feature episode
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
        </div>
      </motion.div>
    </div>
  );
}
