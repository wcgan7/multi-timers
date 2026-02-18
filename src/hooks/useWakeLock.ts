import { useEffect, useRef } from 'react';
import { useTimerContext } from '../context/TimerContext';

/**
 * Manages the Screen Wake Lock API based on timer state.
 *
 * Acquires a wake lock when any timer transitions to `'running'` status to
 * prevent the device screen from auto-locking during brewing. Releases the
 * lock when all timers are idle, paused, or finished. Re-acquires the lock
 * on `visibilitychange` → `'visible'` because the browser automatically
 * releases wake locks when the page becomes hidden.
 *
 * All wake lock operations are wrapped in try/catch for graceful degradation
 * on browsers that do not support the API (requires Safari 16.4+, iOS 18.4+
 * for standalone PWAs).
 */
export function useWakeLock(): void {
  const { timers } = useTimerContext();
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  const hasRunningTimer = timers.some((t) => t.status === 'running');

  // Keep a ref to the latest running state so the visibilitychange handler
  // always reads fresh values without needing to be re-registered.
  const hasRunningTimerRef = useRef(hasRunningTimer);
  hasRunningTimerRef.current = hasRunningTimer;

  // -------------------------------------------------------------------
  // Acquire or release the wake lock based on timer state.
  // Uses a cancelled flag to avoid dangling operations on rapid transitions.
  // -------------------------------------------------------------------

  useEffect(() => {
    if (!isWakeLockSupported()) return;

    let cancelled = false;

    if (hasRunningTimer) {
      acquireWakeLock(sentinelRef, () => cancelled);
    } else {
      releaseWakeLock(sentinelRef);
    }

    return () => {
      cancelled = true;
      releaseWakeLock(sentinelRef);
    };
  }, [hasRunningTimer]);

  // -------------------------------------------------------------------
  // Re-acquire wake lock when page becomes visible again.
  // The browser releases wake locks automatically when the page is hidden.
  // -------------------------------------------------------------------

  useEffect(() => {
    if (!isWakeLockSupported()) return;

    let cancelled = false;

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        hasRunningTimerRef.current
      ) {
        acquireWakeLock(sentinelRef, () => cancelled);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);
}

/**
 * Check whether the Screen Wake Lock API is available in this browser.
 */
function isWakeLockSupported(): boolean {
  return 'wakeLock' in navigator;
}

/**
 * Request a screen wake lock, storing the sentinel in the provided ref.
 * No-op if a wake lock is already held or if the effect was cancelled.
 */
async function acquireWakeLock(
  sentinelRef: React.RefObject<WakeLockSentinel | null>,
  isCancelled: () => boolean,
): Promise<void> {
  // Skip if we already hold an active sentinel
  if (sentinelRef.current && !sentinelRef.current.released) return;

  try {
    const sentinel = await navigator.wakeLock.request('screen');
    if (isCancelled()) {
      // Effect was cleaned up while we awaited — release immediately
      try {
        await sentinel.release();
      } catch {
        // Ignore release errors during cancellation cleanup
      }
      return;
    }
    sentinelRef.current = sentinel;
  } catch {
    // Wake lock request can fail if the page is not visible or the
    // device does not support it. Fail silently — this is non-critical.
  }
}

/**
 * Release the currently held wake lock, if any.
 */
async function releaseWakeLock(
  sentinelRef: React.RefObject<WakeLockSentinel | null>,
): Promise<void> {
  const sentinel = sentinelRef.current;
  if (!sentinel) return;

  sentinelRef.current = null;

  try {
    await sentinel.release();
  } catch {
    // Release can fail if the sentinel was already released. Ignore.
  }
}
