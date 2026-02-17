import { useRef, useCallback } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

/** Options accepted by the {@link useLongPress} hook. */
export interface UseLongPressOptions {
  /** Callback fired when a long-press gesture is detected. */
  onLongPress: () => void;
  /** Optional callback fired on a regular (short) press / tap. */
  onPress?: () => void;
  /** Duration in ms the pointer must be held to count as a long-press. @defaultValue 500 */
  threshold?: number;
  /** Max pointer movement in px before the gesture is cancelled. @defaultValue 10 */
  moveTolerance?: number;
}

/** Pointer-event handler props returned by {@link useLongPress}. */
export interface LongPressHandlers {
  onPointerDown: (e: ReactPointerEvent) => void;
  onPointerUp: (e: ReactPointerEvent) => void;
  onPointerMove: (e: ReactPointerEvent) => void;
}

/**
 * Detect long-press gestures on an element.
 *
 * Tracks `pointerdown` / `pointerup` events with a configurable threshold
 * (default 500 ms). The gesture is cancelled if the pointer moves beyond a
 * small tolerance (~10 px) to avoid accidental triggers during scroll.
 *
 * @param options - Configuration including callbacks and optional thresholds.
 * @returns Handler props to spread onto the target element.
 *
 * @example
 * ```tsx
 * const handlers = useLongPress({ onLongPress: openSettings });
 * return <div {...handlers}>Hold me</div>;
 * ```
 */
export function useLongPress(options: UseLongPressOptions): LongPressHandlers {
  const {
    onLongPress,
    onPress,
    threshold = 500,
    moveTolerance = 10,
  } = options;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      longPressTriggeredRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };

      clear();
      timerRef.current = setTimeout(() => {
        longPressTriggeredRef.current = true;
        onLongPress();
      }, threshold);
    },
    [onLongPress, threshold, clear],
  );

  const onPointerUp = useCallback(
    (_e: ReactPointerEvent) => {
      if (!longPressTriggeredRef.current && startPosRef.current !== null) {
        onPress?.();
      }
      clear();
      startPosRef.current = null;
    },
    [onPress, clear],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      if (startPosRef.current === null) return;

      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance > moveTolerance) {
        clear();
        startPosRef.current = null;
      }
    },
    [moveTolerance, clear],
  );

  return { onPointerDown, onPointerUp, onPointerMove };
}
