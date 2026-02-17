import { useEffect, useRef, useState } from 'react';

/**
 * Returns a progress float (0.0–1.0) that drains smoothly at display refresh
 * rate, interpolating between Worker tick updates for fluid ring animation.
 *
 * - Uses `requestAnimationFrame` so the loop pauses automatically when the
 *   page is hidden (no wasted cycles).
 * - On visibility change / resume, progress snaps to the correct value
 *   based on the current `remainingSeconds`.
 * - Cleans up the rAF on unmount.
 *
 * @param remainingSeconds - Seconds left on the timer (updated by the Worker).
 * @param totalDurationSeconds - Total timer duration in seconds.
 * @returns A progress value from 0.0 (empty) to 1.0 (full).
 */
export function useTimerAnimation(
  remainingSeconds: number,
  totalDurationSeconds: number,
): number {
  const rafId = useRef<number>(0);
  const lastTickTime = useRef<number>(0);
  const lastRemaining = useRef<number>(remainingSeconds);

  // Use a raw progress ref for rAF updates to avoid re-renders per frame.
  // We sync to React state at ~60 fps via the rAF loop.
  const [progress, setProgress] = useState<number>(() =>
    totalDurationSeconds > 0 ? remainingSeconds / totalDurationSeconds : 0,
  );

  useEffect(() => {
    // Guard against divide-by-zero; nothing to animate.
    if (totalDurationSeconds <= 0) {
      setProgress(0);
      return;
    }

    // When the Worker pushes a new remainingSeconds value, record the wall-
    // clock time so the rAF loop can interpolate from this anchor.
    lastRemaining.current = remainingSeconds;
    lastTickTime.current = performance.now();

    // Snap progress immediately so the first frame is correct (also handles
    // visibility-change resume where rAF hasn't run yet).
    const snapped = Math.min(
      Math.max(remainingSeconds / totalDurationSeconds, 0),
      1,
    );
    setProgress(snapped);

    const animate = (now: number) => {
      const elapsed = (now - lastTickTime.current) / 1000;
      const interpolated = lastRemaining.current - elapsed;
      const value = Math.min(
        Math.max(interpolated / totalDurationSeconds, 0),
        1,
      );
      setProgress(value);
      rafId.current = requestAnimationFrame(animate);
    };

    rafId.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId.current);
    };
  }, [remainingSeconds, totalDurationSeconds]);

  return progress;
}
