import { useCallback, useEffect, useRef } from 'react';
import { useTimerContext } from '../context/TimerContext';
import type { TimerAction } from '../types/timer';
import type { WorkerCommand, WorkerTick } from '../types/worker';

// ---------------------------------------------------------------------------
// Singleton Web Worker (shared across all useTimer instances)
// ---------------------------------------------------------------------------

/**
 * Set of callbacks that are invoked on every Worker tick (or fallback tick).
 * Each `useTimer` instance registers its own listener keyed by timer id.
 */
const tickListeners = new Map<string, () => void>();

let worker: Worker | null = null;
let fallbackIntervalId: ReturnType<typeof setInterval> | null = null;
let workerRefCount = 0;
let workerInitialised = false;

/**
 * Set of timer ids that have been counted toward {@link activeTimerCount}.
 * Prevents double-counting from StrictMode remounts or duplicate start calls.
 */
const trackedTimerIds = new Set<string>();

/** Number of timers currently in "running" status. */
let activeTimerCount = 0;

/**
 * Broadcast a tick to every registered listener.
 * Called either from the Worker message handler or the fallback interval.
 */
function broadcastTick(): void {
  tickListeners.forEach((cb) => cb());
}

/** Tell the worker (or fallback) to start ticking. */
function requestStart(): void {
  if (worker) {
    const cmd: WorkerCommand = { command: 'start' };
    worker.postMessage(cmd);
  } else if (fallbackIntervalId === null) {
    fallbackIntervalId = setInterval(broadcastTick, 250);
  }
}

/** Tell the worker (or fallback) to stop ticking. */
function requestStop(): void {
  if (worker) {
    const cmd: WorkerCommand = { command: 'stop' };
    worker.postMessage(cmd);
  } else if (fallbackIntervalId !== null) {
    clearInterval(fallbackIntervalId);
    fallbackIntervalId = null;
  }
}

/**
 * Register a timer as actively running and start the tick source if needed.
 * Uses an id-based set to prevent double-counting.
 *
 * @param id - The timer id to track.
 */
function trackStart(id: string): void {
  if (trackedTimerIds.has(id)) return;
  trackedTimerIds.add(id);
  activeTimerCount++;
  if (activeTimerCount === 1) {
    requestStart();
  }
}

/**
 * Unregister a timer as actively running and stop the tick source when
 * no timers remain active. No-op if the id is not currently tracked.
 *
 * @param id - The timer id to untrack.
 */
function trackStop(id: string): void {
  if (!trackedTimerIds.has(id)) return;
  trackedTimerIds.delete(id);
  activeTimerCount = Math.max(0, activeTimerCount - 1);
  if (activeTimerCount === 0) {
    requestStop();
  }
}

/**
 * Initialise the singleton Web Worker (or fall back to `setInterval`).
 *
 * Called once per mount of the first `useTimer` consumer. Subsequent calls
 * only bump the reference counter so we know when to tear down.
 *
 * Skips initialisation entirely when `window` is not available (SSR).
 */
function initWorker(): void {
  workerRefCount++;
  if (workerInitialised) return;
  workerInitialised = true;

  // Guard against SSR — no Worker or setInterval needed on the server.
  if (typeof window === 'undefined') return;

  try {
    // Vite resolves worker URLs at build time via `new URL(…, import.meta.url)`.
    worker = new Worker(new URL('../workers/timer.worker.ts', import.meta.url), {
      type: 'module',
    });
    // The worker posts `{ type: 'tick', now }` but we deliberately ignore
    // `now` and use main-thread `Date.now()` inside each tick listener.
    // This avoids inaccuracy from message-passing latency between the
    // worker thread and the main thread.
    worker.onmessage = (_e: MessageEvent<WorkerTick>) => {
      broadcastTick();
    };
    worker.onerror = () => {
      // Worker failed after creation — fall back to main-thread interval.
      worker?.terminate();
      worker = null;
      if (activeTimerCount > 0 && fallbackIntervalId === null) {
        fallbackIntervalId = setInterval(broadcastTick, 250);
      }
    };
  } catch {
    // Worker construction failed — use fallback.
    worker = null;
  }
}

/** Decrement refcount; when it reaches 0, tear down the worker. */
function releaseWorker(): void {
  workerRefCount--;
  if (workerRefCount <= 0) {
    workerRefCount = 0;
    worker?.terminate();
    worker = null;
    if (fallbackIntervalId !== null) {
      clearInterval(fallbackIntervalId);
      fallbackIntervalId = null;
    }
    workerInitialised = false;
    activeTimerCount = 0;
    trackedTimerIds.clear();
  }
}

// ---------------------------------------------------------------------------
// useTimer hook
// ---------------------------------------------------------------------------

/** Control functions returned by {@link useTimer} for a single timer. */
export interface UseTimerReturn {
  /** Start (or resume) the timer. */
  start: () => void;
  /** Pause the timer, preserving remaining time. */
  pause: () => void;
  /** Reset the timer to its full duration. */
  reset: () => void;
  /** Toggle between start and pause based on the current status. */
  toggleStartPause: () => void;
}

/**
 * Evaluate a running timer against wall-clock time and dispatch the
 * appropriate action (TICK or FINISH). Shared by the tick listener and
 * visibility-recovery handler to eliminate duplication.
 *
 * Only dispatches TICK when the computed `remainingSeconds` differs from
 * the current value, avoiding redundant renders (~3 of every 4 ticks at
 * 250 ms would otherwise produce no visible state change).
 */
function evaluateRunningTimer(
  endTimestamp: number,
  currentRemainingSeconds: number,
  id: string,
  dispatch: React.Dispatch<TimerAction>,
): void {
  const remainingMs = Math.max(0, endTimestamp - Date.now());
  if (remainingMs <= 0) {
    dispatch({ type: 'FINISH', id });
    trackStop(id);
  } else {
    const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
    if (remainingSeconds !== currentRemainingSeconds) {
      dispatch({ type: 'TICK', id, remainingSeconds });
    }
  }
}

/**
 * Hook that drives a single timer identified by `id`.
 *
 * Manages the singleton Web Worker lifecycle, dispatches actions to the
 * shared reducer (via {@link useTimerContext}), and handles visibility-change
 * recovery so timers stay accurate across tab switches and device sleep.
 *
 * Falls back to a main-thread `setInterval` (250 ms) when the Web Worker
 * cannot be initialised.
 *
 * @param id - The unique identifier of the timer to control.
 * @returns Control functions to start, pause, reset, or toggle the timer.
 */
export function useTimer(id: string): UseTimerReturn {
  const { timers, dispatch } = useTimerContext();
  const timer = timers.find((t) => t.id === id);

  // Keep a ref to the latest timer so callbacks always read fresh state
  // without needing to be re-created on every render.
  const timerRef = useRef(timer);
  timerRef.current = timer;

  // Keep a ref to dispatch (stable by React guarantees, but belt-and-suspenders).
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;

  // -----------------------------------------------------------------------
  // Worker initialisation & teardown
  // -----------------------------------------------------------------------

  useEffect(() => {
    initWorker();
    return () => {
      releaseWorker();
    };
  }, []);

  // -----------------------------------------------------------------------
  // Tick listener
  // -----------------------------------------------------------------------

  useEffect(() => {
    const onTick = () => {
      const t = timerRef.current;
      if (!t || t.status !== 'running' || t.endTimestamp === null) return;
      evaluateRunningTimer(t.endTimestamp, t.remainingSeconds, id, dispatchRef.current);
    };

    tickListeners.set(id, onTick);
    return () => {
      tickListeners.delete(id);
    };
  }, [id]);

  // -----------------------------------------------------------------------
  // Visibility / focus recovery
  // -----------------------------------------------------------------------

  useEffect(() => {
    const recalc = () => {
      const t = timerRef.current;
      if (!t || t.status !== 'running' || t.endTimestamp === null) return;
      evaluateRunningTimer(t.endTimestamp, t.remainingSeconds, id, dispatchRef.current);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        recalc();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', recalc);
    window.addEventListener('focus', recalc);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', recalc);
      window.removeEventListener('focus', recalc);
    };
  }, [id]);

  // -----------------------------------------------------------------------
  // On mount, if this timer is already running (e.g. restored from
  // localStorage), make sure the tick source is active.
  // Uses trackStart's id-based dedup to handle StrictMode double-mount.
  //
  // Status is read via timerRef to avoid needing it as a dependency —
  // runtime status changes are handled by start/pause callbacks.
  // -----------------------------------------------------------------------

  useEffect(() => {
    const t = timerRef.current;
    if (t?.status === 'running') {
      trackStart(id);
    }
    return () => {
      if (trackedTimerIds.has(id) && timerRef.current?.status === 'running') {
        trackStop(id);
      }
    };
  }, [id]);

  // -----------------------------------------------------------------------
  // Control functions
  // -----------------------------------------------------------------------

  const start = useCallback(() => {
    const t = timerRef.current;
    if (!t || t.status === 'running') return;

    dispatchRef.current({ type: 'START', id });
    trackStart(id);
  }, [id]);

  const pause = useCallback(() => {
    const t = timerRef.current;
    if (!t || t.status !== 'running') return;

    dispatchRef.current({ type: 'PAUSE', id });
    trackStop(id);
  }, [id]);

  const reset = useCallback(() => {
    const t = timerRef.current;
    if (!t) return;

    const wasRunning = t.status === 'running';
    dispatchRef.current({ type: 'RESET', id });
    if (wasRunning) {
      trackStop(id);
    }
  }, [id]);

  const toggleStartPause = useCallback(() => {
    const t = timerRef.current;
    if (!t) return;

    if (t.status === 'running') {
      pause();
    } else {
      start();
    }
  }, [start, pause]);

  return { start, pause, reset, toggleStartPause };
}

// ---------------------------------------------------------------------------
// Test helper — tree-shaken from production builds (never imported by app code).
// ---------------------------------------------------------------------------

/**
 * Reset all module-scoped singleton state. **Test-only** — must not be
 * called in production code. Clears the worker, fallback interval,
 * reference counters, and tracked timer ids.
 *
 * @internal Exported for test teardown only. Tree-shaken from production
 * bundles because no application code imports it.
 */
export function __resetForTesting(): void {
  worker?.terminate();
  worker = null;
  if (fallbackIntervalId !== null) {
    clearInterval(fallbackIntervalId);
    fallbackIntervalId = null;
  }
  workerRefCount = 0;
  workerInitialised = false;
  activeTimerCount = 0;
  trackedTimerIds.clear();
  tickListeners.clear();
}
