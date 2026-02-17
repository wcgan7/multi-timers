import { useEffect, useRef } from 'react';
import { useTimerContext } from '../context/TimerContext';
import { playAlertSound } from '../utils/alertSound';
import type { TimerStatus } from '../types/timer';

/**
 * Plays an alert sound whenever any timer transitions to `'finished'` status.
 *
 * Tracks the previous status of each timer and fires the alert only on the
 * transition edge (not on every render while a timer stays finished). This
 * covers three scenarios:
 *
 * 1. **Normal finish** — timer counts down to 0 while the app is in the foreground.
 * 2. **Background finish** — timer expired while the app was suspended/backgrounded.
 *    On resume, the context reconciles the timer to `'finished'`, and this hook
 *    detects the status change and plays the sound immediately.
 * 3. **Page reload** — `loadState` reconciles expired timers before mount. The hook
 *    detects timers whose status is `'finished'` but whose previous status is
 *    unknown (first render) and plays the sound for any timer that appears to
 *    have been reconciled (i.e. was not idle-finished from the start — we check
 *    `remainingSeconds === 0` as a proxy for "was running, now finished").
 *
 * Must be rendered inside a {@link TimerProvider}.
 */
export function useTimerAlert(): void {
  const { timers } = useTimerContext();

  // Keep a ref to the latest timers so the visibility handler never goes stale.
  const timersRef = useRef(timers);
  timersRef.current = timers;

  // Map of timer id → last known status, used for edge detection.
  const prevStatusRef = useRef<Map<string, TimerStatus>>(new Map());

  useEffect(() => {
    const prevMap = prevStatusRef.current;
    let shouldPlay = false;

    for (const timer of timers) {
      const prev = prevMap.get(timer.id);

      // Edge detection: fire when transitioning *to* finished.
      // - prev is a known non-finished status → normal transition.
      // - prev is undefined (first render after mount/reload) AND the timer
      //   is finished with remainingSeconds === 0 → reconciled while
      //   backgrounded or across a page reload. Play the alert.
      if (timer.status === 'finished') {
        if (prev !== undefined && prev !== 'finished') {
          shouldPlay = true;
        } else if (prev === undefined && timer.remainingSeconds === 0) {
          shouldPlay = true;
        }
      }

      prevMap.set(timer.id, timer.status);
    }

    if (shouldPlay) {
      // Fire-and-forget — playAlertSound handles errors internally
      void playAlertSound();
    }
  }, [timers]);

  // -------------------------------------------------------------------
  // Background resume: re-check timers when the app becomes visible.
  // The context will have reconciled any expired timers already (via
  // evaluateRunningTimer in useTimer), so we just need to ensure we
  // detect the transition. Because the context update triggers a
  // re-render which fires the effect above, this is handled
  // automatically. However, for cold resume (e.g. iOS PWA unfreezing
  // where the component tree is preserved but no re-render fires),
  // we explicitly check on visibility change.
  //
  // Uses timersRef (not the captured `timers`) to avoid closing over a
  // stale array — the handler is registered once and always reads the
  // latest value.
  // -------------------------------------------------------------------

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;

      const prevMap = prevStatusRef.current;
      const currentTimers = timersRef.current;
      let shouldPlay = false;

      for (const timer of currentTimers) {
        const prev = prevMap.get(timer.id);
        if (timer.status === 'finished' && prev !== undefined && prev !== 'finished') {
          shouldPlay = true;
          prevMap.set(timer.id, timer.status);
        }
      }

      if (shouldPlay) {
        void playAlertSound();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []); // Stable — reads from refs, no stale captures
}
