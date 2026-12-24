import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Loader2, MoreHorizontal, RotateCw, Share, Star, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FuyutsukiMark } from './FuyutsukiMark';
import {
  DEFAULT_DOMINANT_COLOR,
  computeCardScale,
  deriveCardStatus,
  formatCardDate,
  isBackFaceVisible,
  snapRotationAngle,
  truncateUsername,
  type DominantColor,
} from '../utils/collectibleCard';
import {
  RATING_VALUES,
  applyUserRating,
  loadAnimeReviewsData,
  loadUserAnimeRating,
  saveAnimeReviewsData,
  saveUserAnimeRating,
  type StarRating,
} from '../utils/reviewsStorage';
import {
  extractDominantColorFromPoster,
  generateCollectibleSharePng,
  type GeneratedShareImage,
} from '../utils/shareImage';
import { getAnimeDisplayTitle } from '../utils/animePresentation';
import { resolveCardThumbnailUrl } from '../services/artworkResolver';
import { syncProgress } from '../services/tracking';
import { fromLocalWatchStatus } from '../services/tracking/statusMap';

const CARD_BASE_W = 236;
const CARD_BASE_H = 354;
const EDGE_LAYERS = [
  { z: -1.25, tone: 'front' as const },
  { z: -2.5, tone: 'front' as const },
  { z: -3.75, tone: 'back' as const },
  { z: -5, tone: 'back' as const },
];

export function CollectibleCard() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const {
    activeCard,
    closeCollectibleCard,
    isAuthenticated,
    currentUser,
    userProfile,
    settings,
    watchStatusMap,
    watchHistory,
    getCompletedAt,
    markAnimeCompleted,
    showToast,
  } = useAppState();

  const shouldReduceMotion = Boolean(prefersReducedMotion || settings.reduceMotion);

  const anime = activeCard?.anime ?? null;
  const animeId = anime?.id ?? '';

  const displayTitle = useMemo(() => {
    if (!anime) return '';
    return getAnimeDisplayTitle(anime, settings.titleLanguage) || anime.title || 'Untitled';
  }, [anime, settings.titleLanguage]);

  const posterUrl = useMemo(() => {
    if (!anime) return undefined;
    return (
      resolveCardThumbnailUrl({
        anilistPoster: anime.anilistPoster,
        posterUrl: anime.posterUrl,
        anikuraPoster: anime.anikuraPoster,
      }) ||
      anime.posterUrl ||
      anime.anilistPoster ||
      anime.anikuraPoster ||
      undefined
    );
  }, [anime]);

  const rawUsername = isAuthenticated
    ? currentUser?.name || userProfile.name || currentUser?.email?.split('@')[0] || 'User'
    : 'Guest';
  const displayUsername = truncateUsername(rawUsername, 16);
  const avatarUrl = isAuthenticated ? userProfile.avatarUrl : undefined;
  const avatarInitial = (displayUsername.charAt(0) || 'G').toUpperCase();

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isDesktop = viewport.w >= 768;
  const scale = computeCardScale(viewport.h, isDesktop);
  const cardWidth = Math.round(CARD_BASE_W * scale);
  const cardHeight = Math.round(CARD_BASE_H * scale);

  const [dominantColor, setDominantColor] = useState<DominantColor>(DEFAULT_DOMINANT_COLOR);
  const [posterFailed, setPosterFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [savedRating, setSavedRating] = useState<StarRating | null>(null);
  const [previewRating, setPreviewRating] = useState<StarRating | null>(null);
  const [isRatingPickerOpen, setRatingPickerOpen] = useState(false);
  const [isActionSheetOpen, setActionSheetOpen] = useState(false);

  const [shareImage, setShareImage] = useState<GeneratedShareImage | null>(null);
  const [isGeneratingShare, setIsGeneratingShare] = useState(false);
  const [sharePendingClick, setSharePendingClick] = useState(false);
  const shareUrlRef = useRef<string | null>(null);

  const [announcement, setAnnouncement] = useState('');
  const [isDraggingOrSpinning, setIsDraggingOrSpinning] = useState(false);
  const [isFlippedStatic, setIsFlippedStatic] = useState(false);

  // Refs for smooth 60fps imperative 3D transform updates
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cardTransformRef = useRef<HTMLDivElement | null>(null);
  const frontSheenRef = useRef<HTMLDivElement | null>(null);
  const backSheenRef = useRef<HTMLDivElement | null>(null);
  const rotationRef = useRef(0);
  const velocityRef = useRef(0);
  const verticalVelocityRef = useRef(0);
  const tiltXRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const swipeYRef = useRef(0);
  const contentShiftRef = useRef<HTMLDivElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const closingViaPopStateRef = useRef(false);

  const pointerStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    mode: 'pending' | 'rotate' | 'dismiss';
    startRotation: number;
  } | null>(null);

  const applyCardRotation = useCallback((angleDeg: number, tiltXDeg = tiltXRef.current) => {
    rotationRef.current = angleDeg;
    tiltXRef.current = tiltXDeg;
    if (cardTransformRef.current) {
      cardTransformRef.current.style.transform = `rotateX(${tiltXDeg.toFixed(2)}deg) rotateY(${angleDeg.toFixed(2)}deg)`;
    }
    // Dynamic specular highlight glides smoothly with card angle
    const sheenPos = 50 + Math.sin((angleDeg * Math.PI) / 180) * 42;
    const sheenOpacity = 0.14 + Math.min(0.28, Math.abs(Math.sin((angleDeg * Math.PI) / 180)) * 0.28);
    if (frontSheenRef.current) {
      frontSheenRef.current.style.background = `linear-gradient(115deg, transparent ${sheenPos - 28}%, rgba(255,255,255,${sheenOpacity.toFixed(2)}) ${sheenPos}%, transparent ${sheenPos + 28}%)`;
    }
    if (backSheenRef.current) {
      const bPos = 100 - sheenPos;
      backSheenRef.current.style.background = `linear-gradient(115deg, transparent ${bPos - 30}%, rgba(255,255,255,${(sheenOpacity + 0.08).toFixed(2)}) ${bPos}%, transparent ${bPos + 30}%)`;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const animateToAngle = useCallback(
    (targetDeg: number, initialVelocityDegPerMs = 0) => {
      stopAnimation();
      setIsDraggingOrSpinning(true);
      const startDeg = rotationRef.current;
      const startTime = performance.now();

      // Short momentum coast (~800ms max) then smooth spring-out to snap target
      if (Math.abs(initialVelocityDegPerMs) > 0.04) {
        let currentDeg = startDeg;
        let currentTiltX = tiltXRef.current;
        let vel = initialVelocityDegPerMs;
        let prevTime = startTime;
        const decayPerMs = 0.0042; // ~800ms decay

        const step = (now: number) => {
          const dt = Math.min(32, Math.max(1, now - prevTime));
          prevTime = now;
          currentDeg += vel * dt;
          vel *= Math.exp(-decayPerMs * dt);
          currentTiltX *= Math.exp(-0.008 * dt);
          applyCardRotation(currentDeg, currentTiltX);

          if (Math.abs(vel) > 0.04 && now - startTime < 780) {
            rafRef.current = window.requestAnimationFrame(step);
          } else {
            const snapTarget = snapRotationAngle(currentDeg);
            const settleStart = currentDeg;
            const settleStartTilt = currentTiltX;
            const settleStartTime = performance.now();
            const settleDuration = 280;
            const settle = (tNow: number) => {
              const p = Math.min(1, (tNow - settleStartTime) / settleDuration);
              const eased = 1 - Math.pow(1 - p, 3);
              applyCardRotation(
                settleStart + (snapTarget - settleStart) * eased,
                settleStartTilt * (1 - eased)
              );
              if (p < 1) {
                rafRef.current = window.requestAnimationFrame(settle);
              } else {
                rafRef.current = null;
                setIsDraggingOrSpinning(false);
              }
            };
            rafRef.current = window.requestAnimationFrame(settle);
          }
        };
        rafRef.current = window.requestAnimationFrame(step);
        return;
      }

      const startTiltX = tiltXRef.current;
      const duration = 320;
      const settle = (now: number) => {
        const p = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        applyCardRotation(
          startDeg + (targetDeg - startDeg) * eased,
          startTiltX * (1 - eased)
        );
        if (p < 1) {
          rafRef.current = window.requestAnimationFrame(settle);
        } else {
          rafRef.current = null;
          setIsDraggingOrSpinning(false);
        }
      };
      rafRef.current = window.requestAnimationFrame(settle);
    },
    [applyCardRotation, stopAnimation]
  );

  // Sync card state on open / anime change
  useEffect(() => {
    if (!anime) {
      stopAnimation();
      setActionSheetOpen(false);
      setRatingPickerOpen(false);
      setPreviewRating(null);
      setIsDraggingOrSpinning(false);
      setIsFlippedStatic(false);
      swipeYRef.current = 0;
      if (contentShiftRef.current) {
        contentShiftRef.current.style.transform = '';
      }
      if (shareUrlRef.current) {
        URL.revokeObjectURL(shareUrlRef.current);
        shareUrlRef.current = null;
      }
      setShareImage(null);
      return;
    }

    const loaded = loadUserAnimeRating(anime.id);
    setSavedRating(loaded);
    setPreviewRating(loaded);
    setPosterFailed(false);
    setAvatarFailed(false);
    setDominantColor(DEFAULT_DOMINANT_COLOR);
    setActionSheetOpen(false);
    setRatingPickerOpen(false);
    setIsFlippedStatic(false);
    rotationRef.current = 0;
    velocityRef.current = 0;
    verticalVelocityRef.current = 0;
    tiltXRef.current = 0;
    swipeYRef.current = 0;
    setSharePendingClick(false);
    if (cardTransformRef.current) {
      cardTransformRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    if (contentShiftRef.current) {
      contentShiftRef.current.style.transform = '';
    }
    setAnnouncement(`Collectible card opened for ${displayTitle}`);
  }, [anime, displayTitle, stopAnimation]);

  // Extract dominant color from poster via /api/img proxy
  useEffect(() => {
    if (!anime || !posterUrl) return;
    const controller = new AbortController();
    extractDominantColorFromPoster(posterUrl, controller.signal)
      .then((color) => {
        if (!controller.signal.aborted) {
          setDominantColor(color);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [anime, posterUrl]);

  // Pre-generate 1080x1350 PNG share image on open and when rating/color changes
  useEffect(() => {
    if (!anime) return;
    const controller = new AbortController();
    let cancelled = false;
    setIsGeneratingShare(true);

    generateCollectibleSharePng(
      {
        title: displayTitle,
        posterUrl,
        username: rawUsername,
        avatarUrl,
        rating: savedRating,
        dominantColor,
      },
      controller.signal
    )
      .then((generated) => {
        if (cancelled) {
          URL.revokeObjectURL(generated.objectUrl);
          return;
        }
        if (shareUrlRef.current) {
          URL.revokeObjectURL(shareUrlRef.current);
        }
        shareUrlRef.current = generated.objectUrl;
        setShareImage(generated);
      })
      .catch(() => {
        if (!cancelled) setShareImage(null);
      })
      .finally(() => {
        if (!cancelled) {
          setIsGeneratingShare(false);
          setSharePendingClick(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [anime, displayTitle, posterUrl, rawUsername, avatarUrl, savedRating, dominantColor]);

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      stopAnimation();
      if (shareUrlRef.current) {
        URL.revokeObjectURL(shareUrlRef.current);
        shareUrlRef.current = null;
      }
    };
  }, [stopAnimation]);

  // Lock body scroll & push history state so Android/iOS back closes the card
  const handleRequestClose = useCallback(
    (skipHistoryBack = false) => {
      setActionSheetOpen(false);
      setRatingPickerOpen(false);
      if (!skipHistoryBack && pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        closingViaPopStateRef.current = true;
        window.history.back();
        return;
      }
      pushedHistoryRef.current = false;
      closeCollectibleCard();
    },
    [closeCollectibleCard]
  );

  useEffect(() => {
    if (!anime) return;
    const prevOverflow = document.body.style.overflow;
    const prevTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';

    const state = { collectibleCard: anime.id };
    window.history.pushState(state, '');
    pushedHistoryRef.current = true;
    closingViaPopStateRef.current = false;

    const onPopState = () => {
      if (closingViaPopStateRef.current) {
        closingViaPopStateRef.current = false;
        closeCollectibleCard();
        return;
      }
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        closeCollectibleCard();
      }
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.touchAction = prevTouchAction;
      window.removeEventListener('popstate', onPopState);
    };
  }, [anime, closeCollectibleCard]);

  // Keyboard navigation: ESC closes innermost modal first; Tab focus trap
  useEffect(() => {
    if (!anime) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.focus({ preventScroll: true });
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isRatingPickerOpen) {
          setPreviewRating(savedRating);
          setRatingPickerOpen(false);
        } else if (isActionSheetOpen) {
          setActionSheetOpen(false);
        } else {
          handleRequestClose();
        }
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [anime, isRatingPickerOpen, isActionSheetOpen, savedRating, handleRequestClose]);

  const completedAt = anime ? getCompletedAt(anime.id) : null;
  const watchStatus = anime ? watchStatusMap[anime.id] : undefined;
  const latestHistory = useMemo(() => {
    if (!anime) return null;
    return watchHistory.find((entry) => entry.animeId === anime.id) ?? null;
  }, [anime, watchHistory]);

  const backStatusLabel = useMemo(
    () =>
      deriveCardStatus({
        status: watchStatus,
        currentEpisode: latestHistory?.episodeNumber ?? latestHistory?.episode ?? null,
        completedAt,
      }),
    [watchStatus, latestHistory, completedAt]
  );

  const formattedCompletionDate = useMemo(() => {
    if (backStatusLabel !== 'completed') return null;
    return formatCardDate(completedAt);
  }, [backStatusLabel, completedAt]);

  const effectiveDisplayRating = isRatingPickerOpen ? previewRating : savedRating;

  const handleCardPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (isActionSheetOpen || isRatingPickerOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stopAnimation();
      e.currentTarget.setPointerCapture(e.pointerId);
      pointerStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastTime: performance.now(),
        mode: 'pending',
        startRotation: rotationRef.current,
      };
    },
    [isActionSheetOpen, isRatingPickerOpen, stopAnimation]
  );

  const handleCardPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const state = pointerStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;

      const dxTotal = e.clientX - state.startX;
      const dyTotal = e.clientY - state.startY;
      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);

      if (state.mode === 'pending') {
        if (Math.abs(dxTotal) < 8 && Math.abs(dyTotal) < 8) return;
        if (Math.abs(dxTotal) >= Math.abs(dyTotal) && !shouldReduceMotion) {
          state.mode = 'rotate';
          setIsDraggingOrSpinning(true);
        } else if (dyTotal > 0) {
          state.mode = 'dismiss';
        } else {
          return;
        }
      }

      if (state.mode === 'rotate') {
        const degPerPx = 0.6;
        const nextAngle = state.startRotation + dxTotal * degPerPx;
        const instantVel = ((e.clientX - state.lastX) * degPerPx) / dt;
        velocityRef.current = velocityRef.current * 0.4 + instantVel * 0.6;
        const nextTiltX = Math.max(-7, Math.min(7, -dyTotal * 0.04));
        applyCardRotation(nextAngle, nextTiltX);
      } else if (state.mode === 'dismiss') {
        const shift = Math.max(0, dyTotal);
        const instantVyPxPerSec = ((e.clientY - state.lastY) / dt) * 1000;
        verticalVelocityRef.current =
          verticalVelocityRef.current * 0.35 + instantVyPxPerSec * 0.65;
        swipeYRef.current = shift;
        if (contentShiftRef.current) {
          contentShiftRef.current.style.transform = `translate3d(0, ${shift}px, 0)`;
        }
      }

      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.lastTime = now;
    },
    [applyCardRotation, shouldReduceMotion]
  );

  const handleCardPointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const state = pointerStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      pointerStateRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Already released
      }

      if (state.mode === 'pending') {
        // Tap on card flips smoothly (especially nice in reduced-motion mode)
        if (shouldReduceMotion) {
          setIsFlippedStatic((prev) => !prev);
        } else {
          const nextSnap = isBackFaceVisible(rotationRef.current)
            ? snapRotationAngle(rotationRef.current) - 180
            : snapRotationAngle(rotationRef.current) + 180;
          animateToAngle(nextSnap, 0);
        }
        return;
      }

      if (state.mode === 'rotate') {
        const vel = velocityRef.current;
        velocityRef.current = 0;
        animateToAngle(snapRotationAngle(rotationRef.current), vel);
        return;
      }

      if (state.mode === 'dismiss') {
        const dy = swipeYRef.current;
        const vyPxPerSec = verticalVelocityRef.current;
        verticalVelocityRef.current = 0;
        if (dy >= 80 || vyPxPerSec > 500) {
          handleRequestClose();
        } else {
          swipeYRef.current = 0;
          if (contentShiftRef.current) {
            contentShiftRef.current.style.transition = 'transform 220ms cubic-bezier(0.22,1,0.36,1)';
            contentShiftRef.current.style.transform = '';
            window.setTimeout(() => {
              if (contentShiftRef.current) contentShiftRef.current.style.transition = '';
            }, 240);
          }
        }
      }
    },
    [animateToAngle, handleRequestClose, shouldReduceMotion]
  );

  // Backdrop vertical swipe-to-close support
  const backdropSwipeRef = useRef<{ startY: number; lastY: number; startTime: number } | null>(null);

  const handleSaveRating = useCallback(() => {
    if (!anime || !previewRating) return;
    const prev = savedRating;
    const reviewsData = loadAnimeReviewsData(anime.id);
    const updatedReviews = applyUserRating(reviewsData, previewRating, prev);
    saveAnimeReviewsData(anime.id, updatedReviews);
    saveUserAnimeRating(anime.id, previewRating);
    setSavedRating(previewRating);
    setRatingPickerOpen(false);
    window.dispatchEvent(
      new CustomEvent('fuyutsuki:rating-updated', {
        detail: { animeId: anime.id, rating: previewRating },
      })
    );
    showToast(`Rated ${previewRating}/10`);

    if (isAuthenticated) {
      const localStatus = watchStatusMap[anime.id] || 'watching';
      const ep = latestHistory?.episodeNumber ?? latestHistory?.episode ?? 0;
      const numericId = Number(anime.id);
      void syncProgress({
        anilistId: Number.isInteger(numericId) && numericId > 0 ? numericId : undefined,
        malId: anime.malId,
        kitsuId: anime.kitsuId,
        episode: ep,
        status: fromLocalWatchStatus(localStatus),
        totalEpisodes: anime.totalEpisodes,
        score: previewRating,
        previousLocalStatus: watchStatusMap[anime.id],
        force: true,
      }).catch(() => {});
    }
  }, [anime, isAuthenticated, latestHistory, previewRating, savedRating, showToast, watchStatusMap]);

  const handleShareClick = useCallback(() => {
    if (!shareImage) {
      if (isGeneratingShare) {
        setSharePendingClick(true);
      }
      showToast('Share image is still preparing');
      return;
    }
    const file = new File([shareImage.blob], shareImage.filename, {
      type: 'image/png',
    });
    // Must stay synchronous with no `await` before navigator.share (iOS gesture requirement).
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] }) &&
      typeof navigator.share === 'function'
    ) {
      void navigator
        .share({
          files: [file],
          title: shareImage.shareTitle,
        })
        .catch(() => {
          // User cancelled share sheet
        });
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = shareImage.objectUrl;
    anchor.download = shareImage.filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    showToast('Saved share card image');
  }, [isGeneratingShare, shareImage, showToast]);

  const handleGoToAnime = useCallback(() => {
    if (!anime) return;
    const targetId = anime.id;
    const targetAnime = anime;
    setActionSheetOpen(false);
    setRatingPickerOpen(false);
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.replaceState(null, '');
    }
    closeCollectibleCard();
    navigate(`/anime/${targetId}`, { state: { anime: targetAnime } });
  }, [anime, closeCollectibleCard, navigate]);

  const handleMarkCompleted = useCallback(() => {
    if (!anime) return;
    setActionSheetOpen(false);
    markAnimeCompleted(anime.id, displayTitle);
  }, [anime, displayTitle, markAnimeCompleted]);

  const handleOpenRatingPicker = useCallback(() => {
    setActionSheetOpen(false);
    setPreviewRating(savedRating);
    setRatingPickerOpen(true);
  }, [savedRating]);

  const handleFlipButton = useCallback(() => {
    if (shouldReduceMotion) {
      setIsFlippedStatic((prev) => !prev);
      return;
    }
    const nextSnap = isBackFaceVisible(rotationRef.current)
      ? snapRotationAngle(rotationRef.current) - 180
      : snapRotationAngle(rotationRef.current) + 180;
    animateToAngle(nextSnap, 0);
  }, [animateToAngle, shouldReduceMotion]);

  const showIdleWobble = !shouldReduceMotion && !isDraggingOrSpinning && !isActionSheetOpen && !isRatingPickerOpen;

  return (
    <AnimatePresence>
      {anime && (
        <motion.div
          key={anime.id}
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`Collectible card for ${displayTitle}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.16 : 0.22 }}
          className="fixed inset-0 z-[110] flex flex-col items-center justify-center overflow-hidden bg-black/90 px-4 outline-none backdrop-blur-2xl"
          style={{
            backgroundColor: 'rgba(5, 5, 7, 0.90)',
            backdropFilter: 'blur(36px) saturate(160%)',
            WebkitBackdropFilter: 'blur(36px) saturate(160%)',
            paddingTop: 'max(16px, env(safe-area-inset-top))',
            paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleRequestClose();
          }}
          onPointerDown={(e) => {
            if (e.target !== e.currentTarget) return;
            backdropSwipeRef.current = {
              startY: e.clientY,
              lastY: e.clientY,
              startTime: performance.now(),
            };
          }}
          onPointerUp={(e) => {
            const b = backdropSwipeRef.current;
            backdropSwipeRef.current = null;
            if (!b) return;
            const dy = e.clientY - b.startY;
            const dt = Math.max(1, performance.now() - b.startTime);
            const vy = (dy / dt) * 1000;
            if (dy >= 80 || vy > 500) handleRequestClose();
          }}
        >
          {/* Screen-reader live announcement */}
          <span className="sr-only" aria-live="polite">
            {announcement}
          </span>

          {/* Deep Apple TV ambient dominant-color spotlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 75% 56% at 50% 42%, rgba(${dominantColor.r}, ${dominantColor.g}, ${dominantColor.b}, 0.34) 0%, rgba(${dominantColor.r}, ${dominantColor.g}, ${dominantColor.b}, 0.08) 42%, rgba(0, 0, 0, 0.35) 75%, rgba(0, 0, 0, 0.72) 100%)`,
            }}
          />

          {/* Main scalable card stage */}
          <div
            ref={contentShiftRef}
            className="relative z-10 flex w-full max-w-[440px] flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Compact Apple TV brand & user lockup */}
            <div
              className="flex flex-col items-center gap-2 select-none"
              style={{ marginBottom: `${Math.round(20 * scale)}px` }}
            >
              <div className="flex items-center gap-1.5 opacity-90">
                <FuyutsukiMark className="h-4 w-4 text-white" />
                <span className="text-[13px] font-semibold tracking-[0.02em] text-white/90">
                  Fuyutsuki
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] py-1 pr-3 pl-1 backdrop-blur-md">
                <div className="avatar-circle flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#141416] text-[11px] font-bold text-white">
                  {avatarUrl && !avatarFailed ? (
                    <img
                      src={avatarUrl}
                      alt={displayUsername}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <span aria-hidden="true">{avatarInitial}</span>
                  )}
                </div>
                <span className="max-w-[180px] truncate text-[13px] font-medium tracking-tight text-white/80">
                  {displayUsername}
                </span>
              </div>
            </div>

            {/* 3D Spatial Collectible Card */}
            <div className="relative flex w-full items-center justify-center">
              <motion.div
                initial={shouldReduceMotion ? { opacity: 0 } : { scale: 0.78, opacity: 0, y: 12 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { scale: 0.88, opacity: 0, y: 8 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0.18 }
                    : { type: 'spring', stiffness: 360, damping: 30 }
                }
                style={{
                  perspective: '1100px',
                  width: `${cardWidth}px`,
                  height: `${cardHeight}px`,
                }}
                className="relative"
              >
                <div
                  className={`h-full w-full ${showIdleWobble ? 'collectible-card-idle' : ''}`}
                  style={{ transformStyle: 'preserve-3d' }}
                >
                  <div
                    ref={cardTransformRef}
                    role="button"
                    tabIndex={0}
                    aria-label={`Flip collectible card for ${displayTitle}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleFlipButton();
                      }
                    }}
                    onPointerDown={handleCardPointerDown}
                    onPointerMove={handleCardPointerMove}
                    onPointerUp={handleCardPointerEnd}
                    onPointerCancel={handleCardPointerEnd}
                    className={`relative h-full w-full select-none ${
                      isDraggingOrSpinning ? 'cursor-grabbing' : 'cursor-grab'
                    }`}
                    style={{
                      transformStyle: 'preserve-3d',
                      touchAction: 'none',
                      transform: shouldReduceMotion
                        ? isFlippedStatic
                          ? 'rotateY(180deg)'
                          : 'rotateY(0deg)'
                        : undefined,
                      transition: shouldReduceMotion ? 'transform 220ms ease' : undefined,
                      WebkitTouchCallout: 'none',
                    }}
                  >
                    {/* 4 stacked depth layers creating real ~5.5px card thickness */}
                    {!shouldReduceMotion &&
                      EDGE_LAYERS.map((layer) => (
                        <div
                          key={layer.z}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-[24px]"
                          style={{
                            transform: `translateZ(${layer.z}px)`,
                            backgroundColor:
                              layer.tone === 'front' ? dominantColor.edgeCss : '#C8C9D0',
                          }}
                        />
                      ))}

                    {/* Front Face */}
                    <div
                      className="absolute inset-0 overflow-hidden rounded-[24px] bg-[#0A0A0A]"
                      style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'translateZ(0.5px)',
                        border: `1px solid ${dominantColor.borderCss}`,
                        boxShadow: `0 30px 72px rgba(0, 0, 0, 0.8), 0 0 48px rgba(${dominantColor.r}, ${dominantColor.g}, ${dominantColor.b}, 0.2)`,
                      }}
                    >
                      {posterUrl && !posterFailed ? (
                        <img
                          src={posterUrl}
                          alt={displayTitle}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          onError={() => setPosterFailed(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#141417] to-[#050506] px-5 text-center">
                          <FuyutsukiMark className="h-10 w-10 text-white/45" />
                          <p className="line-clamp-3 text-base font-bold text-white/90">
                            {displayTitle}
                          </p>
                          <span className="text-xs font-medium tracking-wide text-white/45">
                            Fuyutsuki
                          </span>
                        </div>
                      )}
                      {/* Dynamic specular light sheen tracking 3D rotation */}
                      <div
                        ref={frontSheenRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 mix-blend-screen"
                        style={{
                          background:
                            'linear-gradient(115deg, transparent 22%, rgba(255,255,255,0.14) 50%, transparent 78%)',
                        }}
                      />
                      {/* Hairline specular inner glass rim */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[23px]"
                        style={{
                          boxShadow:
                            'inset 0 1px 0 rgba(255, 255, 255, 0.34), inset 0 0 0 0.5px rgba(255, 255, 255, 0.14)',
                        }}
                      />
                    </div>

                    {/* Back Face (Apple TV anodized pearl-titanium card) */}
                    <div
                      className="absolute inset-0 flex flex-col items-center justify-between overflow-hidden rounded-[24px] px-5 py-6 text-center"
                      style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg) translateZ(5.5px)',
                        background:
                          'linear-gradient(152deg, #DCDCE2 0%, #F5F5F7 42%, #C2C3CB 100%)',
                        border: '1px solid rgba(255, 255, 255, 0.72)',
                        boxShadow: '0 30px 72px rgba(0, 0, 0, 0.75)',
                      }}
                    >
                      {/* Dynamic specular sheen */}
                      <div
                        ref={backSheenRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.42) 50%, transparent 80%)',
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[23px]"
                        style={{
                          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.9)',
                        }}
                      />

                      <div className="relative z-10 w-full">
                        <p
                          className="truncate font-semibold tracking-tight text-[#1D1D1F]"
                          style={{ fontSize: `${Math.round(15 * scale)}px` }}
                        >
                          {displayUsername}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold tracking-[0.12em] text-[#55555B] uppercase">
                          {backStatusLabel}
                        </p>
                      </div>

                      <div className="relative z-10 flex flex-col items-center gap-3">
                        <div
                          className="flex flex-col items-center justify-center rounded-full"
                          style={{
                            width: `${Math.round(96 * scale)}px`,
                            height: `${Math.round(96 * scale)}px`,
                            backgroundColor: effectiveDisplayRating
                              ? 'rgba(29, 29, 31, 0.92)'
                              : 'rgba(255, 255, 255, 0.5)',
                            boxShadow: effectiveDisplayRating
                              ? '0 10px 26px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.25)'
                              : 'inset 0 1px 2px rgba(255, 255, 255, 0.8), 0 4px 12px rgba(0, 0, 0, 0.06)',
                          }}
                        >
                          {effectiveDisplayRating ? (
                            <>
                              <div className="flex items-baseline gap-0.5 leading-none text-white tabular-nums">
                                <span
                                  className="font-bold tracking-tight"
                                  style={{ fontSize: `${Math.round(32 * scale)}px` }}
                                >
                                  {effectiveDisplayRating}
                                </span>
                                <span className="text-[12px] font-semibold text-white/55">
                                  /10
                                </span>
                              </div>
                              <Star
                                className="mt-1 h-3.5 w-3.5 fill-white text-white"
                                aria-hidden="true"
                              />
                            </>
                          ) : (
                            <Star
                              className="fill-[#8E8E93]/45 text-[#6E6E73]"
                              style={{
                                width: `${Math.round(44 * scale)}px`,
                                height: `${Math.round(44 * scale)}px`,
                              }}
                              strokeWidth={1.3}
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        {formattedCompletionDate && (
                          <p
                            className="font-medium tracking-tight text-[#424245] tabular-nums"
                            style={{ fontSize: `${Math.round(13 * scale)}px` }}
                          >
                            {formattedCompletionDate}
                          </p>
                        )}
                      </div>

                      <div className="relative z-10 w-full">
                        <p
                          className="line-clamp-2 px-1 leading-tight font-semibold tracking-tight text-[#1D1D1F]/90"
                          style={{ fontSize: `${Math.round(13 * scale)}px` }}
                        >
                          {displayTitle}
                        </p>
                        <div className="mt-2.5 flex items-center justify-center gap-1 opacity-65">
                          <FuyutsukiMark className="h-3.5 w-3.5 text-[#1D1D1F]" />
                          <span className="text-[12px] font-bold tracking-tight text-[#1D1D1F]">
                            Fuyutsuki
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Balanced Anime Title */}
            <h2
              className="line-clamp-2 max-w-[320px] px-2 text-center leading-snug font-bold tracking-tight text-balance text-white"
              style={{
                marginTop: `${Math.round(24 * scale)}px`,
                fontSize: `${Math.round(21 * scale)}px`,
              }}
            >
              {displayTitle}
            </h2>

            {/* Refined Rating Readout or Frosted Rate CTA */}
            <div
              className="flex flex-col items-center"
              style={{ marginTop: `${Math.round(10 * scale)}px` }}
            >
              {effectiveDisplayRating ? (
                <button
                  type="button"
                  onClick={handleOpenRatingPicker}
                  aria-label={`Your rating is ${effectiveDisplayRating} out of 10. Tap to edit rating.`}
                  className="group flex flex-col items-center rounded-2xl px-4 py-1 transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="leading-none font-bold tracking-tight text-white tabular-nums"
                      style={{ fontSize: `${Math.round(42 * scale)}px` }}
                    >
                      {effectiveDisplayRating}
                    </span>
                    <span
                      className="flex items-center justify-center rounded-full bg-white shadow-sm"
                      style={{
                        width: `${Math.round(30 * scale)}px`,
                        height: `${Math.round(30 * scale)}px`,
                      }}
                    >
                      <Star
                        className="fill-black text-black"
                        style={{
                          width: `${Math.round(17 * scale)}px`,
                          height: `${Math.round(17 * scale)}px`,
                        }}
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  <span className="mt-1 text-[12px] font-medium tracking-wide text-white/55">
                    Your rating
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenRatingPicker}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-4 py-1.5 text-[13px] font-semibold text-white/90 backdrop-blur-md transition-colors hover:border-white/30 hover:bg-white/[0.14] hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Star className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                  <span>Rate</span>
                </button>
              )}
            </div>

            {/* Centered Apple TV Liquid Glass Action Bar */}
            <div
              className="flex items-center justify-center gap-3"
              style={{ marginTop: `${Math.round(22 * scale)}px` }}
            >
              <button
                type="button"
                onClick={handleFlipButton}
                aria-label={isFlippedStatic ? 'Show front' : 'Flip card'}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/16 bg-white/[0.1] text-white backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-white/[0.18] active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
              >
                <RotateCw className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleShareClick}
                aria-label="Share collectible card"
                className="flex h-12 min-w-[138px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[16px] font-semibold text-black shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform hover:scale-[1.02] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {sharePendingClick && isGeneratingShare && !shareImage ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Share className="h-4.5 w-4.5 stroke-[2.2]" aria-hidden="true" />
                )}
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => setActionSheetOpen(true)}
                aria-label="More options"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/16 bg-white/[0.1] text-white backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-white/[0.18] active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
              >
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Close button top-right (44px+ touch target, frosted glass) */}
          <button
            type="button"
            onClick={() => handleRequestClose()}
            aria-label="Close collectible card"
            className="absolute top-4 right-4 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/16 bg-white/[0.08] text-white/85 backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-white/[0.16] hover:text-white focus-visible:outline-2 focus-visible:outline-white sm:top-6 sm:right-6"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Apple TV frosted bottom "..." Action Sheet */}
          <AnimatePresence>
            {isActionSheetOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-[120] flex items-end justify-center bg-black/68 p-4 backdrop-blur-sm"
                style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
                onClick={() => setActionSheetOpen(false)}
              >
                <motion.div
                  initial={{ y: 120, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 120, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="w-full max-w-sm space-y-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/12 bg-[#0C0C0E]/92 backdrop-blur-2xl">
                    <button
                      type="button"
                      onClick={handleOpenRatingPicker}
                      className="flex min-h-[50px] w-full items-center justify-center py-3.5 text-[16px] font-medium text-white transition-colors hover:bg-white/10"
                    >
                      Edit rating
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkCompleted}
                      className="flex min-h-[50px] w-full items-center justify-center py-3.5 text-[16px] font-medium text-white transition-colors hover:bg-white/10"
                    >
                      Mark as completed
                    </button>
                    <button
                      type="button"
                      onClick={handleGoToAnime}
                      className="flex min-h-[50px] w-full items-center justify-center py-3.5 text-[16px] font-medium text-white transition-colors hover:bg-white/10"
                    >
                      Go to anime
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActionSheetOpen(false)}
                    className="flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-white/12 bg-[#0C0C0E]/92 py-3.5 text-[16px] font-semibold text-white backdrop-blur-2xl transition-colors hover:bg-white/15"
                  >
                    Cancel
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 1–10 Rating Picker Modal */}
          <AnimatePresence>
            {isRatingPickerOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-[125] flex items-end justify-center bg-black/72 p-4 backdrop-blur-sm sm:items-center"
                style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
                onClick={() => {
                  setPreviewRating(savedRating);
                  setRatingPickerOpen(false);
                }}
              >
                <motion.div
                  initial={{ y: 40, opacity: 0, scale: 0.96 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: 30, opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0C0C0E]/95 p-5 shadow-2xl backdrop-blur-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-bold tracking-tight text-white">Edit rating</h3>
                      <p className="mt-0.5 text-xs text-white/55 tabular-nums">
                        {previewRating ? `${previewRating} / 10` : 'Choose a score from 1 to 10'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewRating(savedRating);
                        setRatingPickerOpen(false);
                      }}
                      aria-label="Cancel rating edit"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/14 bg-white/[0.08] text-white/80 hover:text-white"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-5 gap-2.5">
                    {RATING_VALUES.map((score) => {
                      const active = previewRating === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setPreviewRating(score)}
                          aria-label={`Select rating ${score} out of 10`}
                          aria-pressed={active}
                          className={`flex h-11 w-full items-center justify-center rounded-full border text-sm font-bold tabular-nums transition-colors ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/14 bg-[#111111] text-white/85 hover:border-white/40 hover:text-white'
                          }`}
                        >
                          {score}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!previewRating}
                      onClick={handleSaveRating}
                      className="min-h-[44px] flex-1 rounded-xl bg-white py-2.5 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewRating(savedRating);
                        setRatingPickerOpen(false);
                      }}
                      className="min-h-[44px] flex-1 rounded-xl border border-white/14 bg-[#111111] py-2.5 text-sm font-semibold text-white transition-colors hover:border-white/35"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
