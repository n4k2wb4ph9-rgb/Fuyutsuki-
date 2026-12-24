import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

export interface UseLongPressOptions {
  onLongPress: (el: HTMLElement | null) => void;
  delayMs?: number;
  moveThresholdPx?: number;
  disabled?: boolean;
}

export const NO_CALLOUT_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
};

/**
 * Fires `onLongPress` after holding a pointer for `delayMs` (default 500 ms),
 * or immediately on desktop right-click (`contextmenu`).
 * Cancels on >10 px move, pointercancel, touchcancel, window scroll, or tab blur.
 * Suppresses the trailing click event after a long-press triggers.
 */
export function useLongPress({
  onLongPress,
  delayMs = 500,
  moveThresholdPx = 10,
  disabled = false,
}: UseLongPressOptions) {
  const timerRef = useRef<number | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const targetElRef = useRef<HTMLElement | null>(null);
  const triggeredRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const onLongPressRef = useRef(onLongPress);
  const disabledRef = useRef(disabled);

  onLongPressRef.current = onLongPress;
  disabledRef.current = disabled;

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPointRef.current = null;
    targetElRef.current = null;
  }, []);

  useEffect(() => {
    const handleScroll = () => cancel();
    const handleBlur = () => cancel();
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    window.addEventListener('blur', handleBlur);
    return () => {
      cancel();
      window.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('blur', handleBlur);
    };
  }, [cancel]);

  useEffect(() => {
    if (disabled) cancel();
  }, [disabled, cancel]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (disabledRef.current) return;
      // Only primary button triggers press-and-hold; right-click uses contextmenu.
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      cancel();
      triggeredRef.current = false;
      startPointRef.current = { x: event.clientX, y: event.clientY };
      targetElRef.current = event.currentTarget;

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (disabledRef.current) return;
        triggeredRef.current = true;
        suppressClickUntilRef.current = Date.now() + 700;
        const el = targetElRef.current;
        startPointRef.current = null;
        targetElRef.current = null;
        onLongPressRef.current(el);
      }, delayMs);
    },
    [cancel, delayMs]
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const start = startPointRef.current;
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (dx * dx + dy * dy > moveThresholdPx * moveThresholdPx) {
        cancel();
      }
    },
    [cancel, moveThresholdPx]
  );

  const onPointerUp = useCallback(() => {
    cancel();
  }, [cancel]);

  const onPointerCancel = useCallback(() => {
    cancel();
  }, [cancel]);

  const onTouchCancel = useCallback(() => {
    cancel();
  }, [cancel]);

  const onContextMenu = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (disabledRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
    suppressClickUntilRef.current = Date.now() + 700;
    onLongPressRef.current(event.currentTarget);
  }, [cancel]);

  const onClickCapture = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (triggeredRef.current || Date.now() < suppressClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
      triggeredRef.current = false;
    }
  }, []);

  const shouldSuppressClick = useCallback(() => {
    if (triggeredRef.current || Date.now() < suppressClickUntilRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onTouchCancel,
      onContextMenu,
      onClickCapture,
      style: NO_CALLOUT_STYLE,
    },
    shouldSuppressClick,
    cancel,
  };
}
