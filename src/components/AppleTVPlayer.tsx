import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import Hls from 'hls.js';
import {
  AlertCircle,
  Captions,
  Check,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RectangleHorizontal,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildProxiedSubtitleUrl,
  choosePlaybackPlan,
  hasValidStreamUrl,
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
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;
const FORBIDDEN_XHR_HEADERS = new Set(['referer', 'user-agent', 'origin', 'host']);

function formatClock(seconds: number): string {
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
  backLabel = 'Back',
  theaterMode = false,
  onToggleTheater,
  onTimeProgress,
  initialTime = 0,
  onNotify,
  variant = 'embedded',
  className = '',
}: AppleTVPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRefs = useRef<Array<HTMLTrackElement | null>>([]);
  const hlsRef = useRef<Hls | null>(null);
  const nativeFallbackUrlRef = useRef<string | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<number | null>(null);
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
  const [isHoveringControls, setIsHoveringControls] = useState(false);
  const [openMenu, setOpenMenu] = useState<'cc' | 'settings' | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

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

  // Load AniSkip intro / outro / recap timestamps (MAL ID via prop or AniList lookup).
  // Re-fetch once media duration is known so episodeLength is accurate.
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
        // Non-fatal — player still works without skip data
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

  // Preserve current playback position when toggling SUB/DUB or switching provider mid-episode
  useEffect(() => {
    setSkipFirstAttempt(false);
    const liveTime = videoRef.current?.currentTime ?? 0;
    if (liveTime >= 1) {
      initialTimeRef.current = liveTime;
      hasAppliedInitialSeekRef.current = false;
    }
  }, [audioMode, provider]);

  const showControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (isPlaying && !openMenu && !isScrubbing && !isHoveringControls) {
      idleTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3000);
    }
  }, [isPlaying, openMenu, isScrubbing, isHoveringControls]);

  useEffect(() => {
    showControlsTemporarily();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [showControlsTemporarily]);

  // Resolve stream via backend Stremio route (/api/stremio/stream or /api/stream/resolve)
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

  // Attach Safari native <video> for /play/ links or HLS.js + /api/proxy on non-Safari browsers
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

    const canPlayNativeHls = Boolean(
      video.canPlayType('application/vnd.apple.mpegurl') ||
        video.canPlayType('application/x-mpegURL')
    );
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isSafari =
      /safari/i.test(ua) &&
      !/chrome|crios|chromium|edg|android|firefox|fxios/i.test(ua);
    const plan = choosePlaybackPlan(stream, {
      canPlayNativeHls,
      hlsJsSupported: Hls.isSupported(),
      isSafari,
    });
    nativeFallbackUrlRef.current = plan.fallbackSrc ?? null;

    if (stream.providerId === 'acuanime') {
      video.crossOrigin = 'anonymous';
    } else {
      video.removeAttribute('crossorigin');
    }

    const localProxyFlag = stream.useLocalProxy !== false;

    if (plan.mode === 'hlsjs') {
      setNativeVideoUrl(undefined);
      let networkRetryCount = 0;
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60,
        xhrSetup(xhr, url) {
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
      hls.subtitleDisplay = filterEnglishSubtitles(stream.subtitles).length === 0;
      hlsRef.current = hls;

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
          const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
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

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;

        const httpStatus = data.response?.code;
        if (
          httpStatus === 415 ||
          data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR
        ) {
          hls.destroy();
          hlsRef.current = null;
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

    return () => {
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
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
    video.playbackRate = playbackRate;
  }, [isMuted, volume, playbackRate]);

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
      // Keep CSS fullscreen if active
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
      const clamped = Math.max(0, cap > 0 ? Math.min(cap, targetSeconds) : targetSeconds);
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

    // Exit path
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

    // Enter path — try standard API, then webkit container, then iOS video, then CSS fallback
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
    // iOS Safari: only the video element can go fullscreen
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
  }, [onNotify, showControlsTemporarily]);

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
        } else if (variant === 'fullscreen' && onBack) {
          onBack();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekRelative, seekStepSeconds, toggleFullscreen, openMenu, variant, onBack]);

  const computePercentFromPointer = (clientX: number): number => {
    const bar = scrubberRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleScrubPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    const pct = computePercentFromPointer(e.clientX);
    if (duration > 0) {
      seekToTime(pct * duration);
    }
  };

  const handleScrubPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pct = computePercentFromPointer(e.clientX);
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

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  const activeSkip = findActiveSkip(
    skipIntervals,
    currentTime,
    skippedSegmentsRef.current
  );

  // Prefer AniSkip; fall back to provider-supplied intro window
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

  const showNextEpisodePill =
    Boolean(onNextEpisode) && duration > 45 && duration - currentTime <= 30;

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

  return (
    <div
      ref={containerRef}
      onMouseMove={showControlsTemporarily}
      onMouseLeave={() => {
        if (isPlaying && !openMenu && !isScrubbing && !isHoveringControls) {
          setControlsVisible(false);
        }
      }}
      className={`player-dark-scope group relative overflow-hidden bg-black text-white select-none ${
        variant === 'fullscreen'
          ? 'h-full w-full'
          : 'aspect-video w-full rounded-3xl border border-white/10 shadow-2xl'
      } ${isFullscreen ? 'is-fullscreen' : ''} ${className}`}
    >
      {/* Dedicated Native VideoPlayer Element */}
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
        onClick={() => {
          if (openMenu) {
            setOpenMenu(null);
          } else {
            togglePlay();
          }
        }}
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
        onPlaying={() => setIsBuffering(false)}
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
          const validDur =
            Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
          if (validDur > 0) {
            setDuration(validDur);
          }
          const pct =
            validDur > 0 ? Math.round((tNow / validDur) * 100) : 0;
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

          // Auto-skip OP / ED / recap via AniSkip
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
          // BitPlay sessions expire (~20m). Re-bridge the same magnet once.
          if (
            stream?.providerId === 'torrentio' &&
            stream.magnetUrl &&
            bitplayRefreshRef.current < 2
          ) {
            bitplayRefreshRef.current += 1;
            setIsLoadingStream(true);
            setResolutionError(null);
            resolveStreamClient(
              {
                kitsuId,
                anilistId,
                tmdbId,
                title,
                episode: episodeNumber,
                preferDub: audioMode === 'DUB',
                provider: 'torrentio',
                pinnedUpstream: stream.magnetUrl,
              }
            )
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
        className="h-full w-full bg-black object-contain"
      />

      {/* Edge Contrast Vignettes */}
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/50 transition-opacity duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)] ${
          controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Loading / Buffering Spinner */}
      {(isLoadingStream || isBuffering) && !resolutionError && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/25 border-t-white" />
        </div>
      )}

      {/* Minimal Apple-Style Playback Unavailable Card */}
      {resolutionError && !isLoadingStream && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/75 px-4 backdrop-blur-md">
          <div className="liquid-glass-surface w-full max-w-md rounded-3xl p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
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



      {/* Top Chrome Bar */}
      <div
        onMouseEnter={() => setIsHoveringControls(true)}
        onMouseLeave={() => setIsHoveringControls(false)}
        className={`absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 px-4 pt-3 transition-opacity duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)] sm:px-6 sm:pt-4 ${
          controlsVisible || !isPlaying || Boolean(resolutionError)
            ? 'opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              className="liquid-glass flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full px-3 text-xs font-semibold text-white transition-transform hover:scale-105"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
          )}
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-widest text-white/65">
              {title}
              {stream?.providerName ? ` · ${stream.providerName}` : ''}
            </p>
            <p className="truncate text-xs font-semibold text-white sm:text-sm">
              {episodeLabel}
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-1.5 sm:gap-2">
          {onAudioModeChange && (
            <button
              type="button"
              onClick={() => onAudioModeChange(audioMode === 'SUB' ? 'DUB' : 'SUB')}
              aria-label={`Audio language ${audioMode}, click to switch`}
              className="liquid-glass flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>{audioMode}</span>
            </button>
          )}

          {/* Captions / Subtitles Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'cc' ? null : 'cc'))}
              aria-label="Subtitles and captions"
              aria-expanded={openMenu === 'cc'}
              className={`liquid-glass flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors ${
                selectedSubtitleIdx >= 0
                  ? 'border-[#0A84FF]/60 bg-[#0A84FF]/25 text-white'
                  : 'text-white/85 hover:bg-white/15'
              }`}
            >
              <Captions className="h-4 w-4" />
              <span className="hidden sm:inline">CC</span>
            </button>

            {openMenu === 'cc' && (
              <div className="liquid-glass-surface absolute right-0 mt-2 max-h-72 w-60 overflow-y-auto rounded-2xl p-2 text-xs text-white shadow-2xl">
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

          {/* Settings & Source Switcher Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'settings' ? null : 'settings'))}
              aria-label="Player settings"
              aria-expanded={openMenu === 'settings'}
              className="liquid-glass flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
            >
              <Settings className="h-4 w-4" />
            </button>

            {openMenu === 'settings' && (
              <div className="liquid-glass-surface absolute right-0 mt-2 max-h-80 w-64 space-y-3 overflow-y-auto rounded-2xl p-3.5 text-xs text-white shadow-2xl">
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

      {/* Center Transport Controls */}
      {!resolutionError && (
        <div
          className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-6 transition-opacity duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)] sm:gap-10 ${
            controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <button
            type="button"
            onClick={() => seekRelative(-seekStepSeconds)}
            aria-label={`Rewind ${seekStepSeconds} seconds`}
            className="liquid-glass pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95"
          >
            <RotateCcw className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-2xl transition-transform hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="ml-0.5 h-7 w-7 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={() => seekRelative(seekStepSeconds)}
            aria-label={`Forward ${seekStepSeconds} seconds`}
            className="liquid-glass pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95"
          >
            <RotateCw className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Next Episode Pill */}
      {showNextEpisodePill && !resolutionError && (
        <button
          type="button"
          onClick={onNextEpisode}
          className="liquid-glass absolute top-20 right-6 z-20 flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white transition-transform hover:scale-105"
        >
          <span>{nextEpisodeLabel || 'Next Episode'}</span>
          <SkipForward className="h-3.5 w-3.5 fill-current" />
        </button>
      )}

      {/* Skip Intro Pill */}
      {showSkipButton && !resolutionError && (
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
          className="liquid-glass absolute right-6 bottom-20 z-20 flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-transform hover:scale-105"
        >
          <span>{skipButtonLabel}</span>
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Bottom Scrubber & Minimal Action Strip */}
      <div
        onMouseEnter={() => setIsHoveringControls(true)}
        onMouseLeave={() => setIsHoveringControls(false)}
        className={`absolute inset-x-0 bottom-0 z-20 px-4 pb-3.5 transition-opacity duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)] sm:px-6 sm:pb-4 ${
          controlsVisible || !isPlaying ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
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
              {formatClock(hoverPercent * duration)}
            </div>
          )}

          <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-[height] duration-150 group-hover/scrubber:h-2">
            <div
              style={{ width: `${bufferedPct}%` }}
              className="absolute inset-y-0 left-0 rounded-full bg-white/30"
            />
            <div
              style={{ width: `${progressPct}%` }}
              className="absolute inset-y-0 left-0 rounded-full bg-white"
            />
          </div>

          <div
            style={{ left: `${progressPct}%` }}
            className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 scale-0 rounded-full bg-white shadow transition-transform duration-150 group-hover/scrubber:scale-100"
          />
        </div>

        <div className="flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-xs font-medium tabular-nums text-white/90">
              {formatClock(currentTime)}{' '}
              <span className="text-white/45">/</span>{' '}
              <span className="text-white/70">
                -{formatClock(Math.max(0, duration - currentTime))}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-white/85" />
                ) : (
                  <Volume2 className="h-4 w-4 text-white" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (val > 0 && isMuted) setIsMuted(false);
                }}
                aria-label="Volume"
                className="hidden h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/30 accent-white sm:block"
              />
            </div>

            {onNextEpisode && (
              <button
                type="button"
                onClick={onNextEpisode}
                aria-label="Next Episode"
                title="Next Episode"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            )}

            {onToggleTheater && (
              <button
                type="button"
                onClick={onToggleTheater}
                aria-pressed={theaterMode}
                aria-label="Toggle theater mode"
                className="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 sm:flex"
              >
                <RectangleHorizontal className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
