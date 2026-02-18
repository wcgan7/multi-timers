// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { TimerProvider, useTimerContext } from '../context/TimerContext';
import type { TimerState } from '../types/timer';
import { useTimer, __resetForTesting } from './useTimer';

/**
 * Tests for the useTimer hook.
 *
 * Singleton module state is reset via the exported `resetForTesting()`
 * helper rather than `vi.resetModules()`, avoiding React dual-instance
 * issues with dynamic imports.
 */

function wrapper({ children }: { children: ReactNode }) {
  return <TimerProvider>{children}</TimerProvider>;
}

/** Create a minimal persisted timer state for localStorage seeding. */
function makeTimer(overrides: Partial<TimerState> = {}): TimerState {
  return {
    id: 'test-timer',
    label: 'Test',
    durationSeconds: 60,
    color: '#000',
    status: 'idle',
    remainingSeconds: 60,
    endTimestamp: null,
    ...overrides,
  };
}

/**
 * Combined hook that returns both the control functions from `useTimer`
 * and the raw timer state from context, enabling tests to assert on
 * observable state changes.
 */
function useTimerWithState(id: string) {
  const controls = useTimer(id);
  const { timers } = useTimerContext();
  const timer = timers.find((t) => t.id === id);
  return { ...controls, timer };
}

describe('useTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();

    // Ensure Worker constructor throws so the hook uses the fallback path.
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Worker not available in test');
        }
      },
    );

    __resetForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('returns start, pause, reset, and toggleStartPause functions', () => {
    const { result } = renderHook(() => useTimer('black-tea'), { wrapper });

    expect(result.current.start).toBeTypeOf('function');
    expect(result.current.pause).toBeTypeOf('function');
    expect(result.current.reset).toBeTypeOf('function');
    expect(result.current.toggleStartPause).toBeTypeOf('function');
  });

  it('start dispatches START and begins fallback ticking', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    expect(result.current.timer?.status).toBe('idle');

    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');
    expect(result.current.timer?.endTimestamp).toBeTypeOf('number');

    // Advance past one tick interval — should dispatch TICK
    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(result.current.timer?.status).toBe('running');
  });

  it('pause dispatches PAUSE, preserves remaining time, and stops ticking', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    // Advance 2 seconds
    vi.setSystemTime(now + 2000);

    act(() => {
      result.current.pause();
    });

    expect(result.current.timer?.status).toBe('paused');
    expect(result.current.timer?.endTimestamp).toBeNull();
    // remainingSeconds should reflect elapsed time (original 180s - ~2s)
    expect(result.current.timer!.remainingSeconds).toBeLessThan(180);
    expect(result.current.timer!.remainingSeconds).toBeGreaterThan(0);
  });

  it('reset dispatches RESET and stops tracking if timer was running', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');

    act(() => {
      result.current.reset();
    });

    expect(result.current.timer?.status).toBe('idle');
    expect(result.current.timer?.remainingSeconds).toBe(result.current.timer?.durationSeconds);
    expect(result.current.timer?.endTimestamp).toBeNull();
  });

  it('toggleStartPause starts an idle timer then pauses it', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    expect(result.current.timer?.status).toBe('idle');

    act(() => {
      result.current.toggleStartPause();
    });

    expect(result.current.timer?.status).toBe('running');

    // Timer should be running now — toggling again should pause
    act(() => {
      result.current.toggleStartPause();
    });

    expect(result.current.timer?.status).toBe('paused');
  });

  it('start is idempotent — calling twice does not double-count', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');

    // Second start should be a no-op (timer already running)
    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');

    // Pause once should be enough to reach 0 active timers
    act(() => {
      result.current.pause();
    });

    expect(result.current.timer?.status).toBe('paused');
  });

  it('pause is a no-op on an idle timer', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    expect(result.current.timer?.status).toBe('idle');

    act(() => {
      result.current.pause();
    });

    // Status should remain idle
    expect(result.current.timer?.status).toBe('idle');
  });

  it('dispatches FINISH when timer reaches 0 on tick', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'short-timer',
          status: 'idle',
          remainingSeconds: 1,
          durationSeconds: 60,
        }),
      ]),
    );

    const { result } = renderHook(() => useTimerWithState('short-timer'), { wrapper });

    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');

    // Advance time past the remaining duration and one tick
    vi.setSystemTime(now + 2000);
    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(result.current.timer?.status).toBe('finished');
    expect(result.current.timer?.remainingSeconds).toBe(0);
  });

  it('handles visibility change recovery for running timers', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    const initialRemaining = result.current.timer!.remainingSeconds;

    // Simulate tab hidden then visible with time elapsed
    vi.setSystemTime(now + 5000);

    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Remaining should have decreased after visibility recovery
    expect(result.current.timer!.remainingSeconds).toBeLessThan(initialRemaining);
    expect(result.current.timer?.status).toBe('running');
  });

  it('handles pageshow event for running timers', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    const initialRemaining = result.current.timer!.remainingSeconds;

    vi.setSystemTime(now + 3000);

    act(() => {
      window.dispatchEvent(new Event('pageshow'));
    });

    expect(result.current.timer!.remainingSeconds).toBeLessThan(initialRemaining);
    expect(result.current.timer?.status).toBe('running');
  });

  it('handles focus event for running timers', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    const initialRemaining = result.current.timer!.remainingSeconds;

    vi.setSystemTime(now + 3000);

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(result.current.timer!.remainingSeconds).toBeLessThan(initialRemaining);
    expect(result.current.timer?.status).toBe('running');
  });

  it('cleans up event listeners on unmount', () => {
    const removeVisibility = vi.spyOn(document, 'removeEventListener');
    const removeWindow = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() => useTimer('black-tea'), { wrapper });

    unmount();

    expect(removeVisibility).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    expect(removeWindow).toHaveBeenCalledWith(
      'pageshow',
      expect.any(Function),
    );
    expect(removeWindow).toHaveBeenCalledWith('focus', expect.any(Function));
  });

  it('cleans up tick listener on unmount', () => {
    const { unmount } = renderHook(() => useTimer('black-tea'), { wrapper });

    // Tick listener should be registered while mounted
    unmount();

    // After unmount, ticking should not cause errors (listener removed)
    act(() => {
      vi.advanceTimersByTime(500);
    });
  });

  it('tracks running timer restored from localStorage on mount', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'restored',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    const { result, unmount } = renderHook(() => useTimerWithState('restored'), { wrapper });

    // Timer should be running (restored from localStorage)
    expect(result.current.timer?.status).toBe('running');

    // Advance to verify fallback interval is running — tick dispatches
    vi.setSystemTime(now + 1000);
    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(result.current.timer?.status).toBe('running');
    expect(result.current.timer!.remainingSeconds).toBeLessThanOrEqual(30);

    unmount();
  });

  it('does not track non-running timers on mount', () => {
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'paused-timer',
          status: 'paused',
          remainingSeconds: 30,
        }),
      ]),
    );

    const { result, unmount } = renderHook(() => useTimerWithState('paused-timer'), {
      wrapper,
    });

    expect(result.current.timer?.status).toBe('paused');

    // Advancing time should not change a paused timer
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(result.current.timer?.status).toBe('paused');
    expect(result.current.timer?.remainingSeconds).toBe(30);

    unmount();
  });

  it('visibility recovery finishes an expired timer', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'expire-me',
          status: 'running',
          remainingSeconds: 5,
          endTimestamp: now + 5000,
        }),
      ]),
    );

    const { result } = renderHook(() => useTimerWithState('expire-me'), { wrapper });

    expect(result.current.timer?.status).toBe('running');

    // Simulate returning to tab after timer expired
    vi.setSystemTime(now + 10_000);
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.timer?.status).toBe('finished');
    expect(result.current.timer?.remainingSeconds).toBe(0);
  });

  it('ignores visibility change when not visible', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    const remainingAfterStart = result.current.timer!.remainingSeconds;

    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Should not have changed — hidden event is ignored
    expect(result.current.timer?.status).toBe('running');
    expect(result.current.timer?.remainingSeconds).toBe(remainingAfterStart);
  });

  it('suppresses tick dispatch when remainingSeconds has not changed', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'tick-test',
          status: 'idle',
          remainingSeconds: 60,
          durationSeconds: 60,
        }),
      ]),
    );

    const { result } = renderHook(() => useTimerWithState('tick-test'), { wrapper });

    act(() => {
      result.current.start();
    });

    // Timer just started — remainingSeconds should be 60
    expect(result.current.timer!.remainingSeconds).toBe(60);

    // Advance only 100ms (within the same second) and trigger a tick.
    // Since Math.ceil((endTimestamp - now - 100) / 1000) still equals 60,
    // the hook should suppress the TICK dispatch (no state change).
    vi.setSystemTime(now + 100);
    act(() => {
      vi.advanceTimersByTime(250);
    });

    // Still 60 — no unnecessary re-render
    expect(result.current.timer!.remainingSeconds).toBe(60);

    // Advance past the 1-second boundary so the computed value drops to 59
    vi.setSystemTime(now + 1100);
    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(result.current.timer!.remainingSeconds).toBe(59);
  });

  it('reset on idle timer does not affect active count', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    expect(result.current.timer?.status).toBe('idle');

    act(() => {
      result.current.reset();
    });

    // Should remain idle with full duration
    expect(result.current.timer?.status).toBe('idle');
    expect(result.current.timer?.remainingSeconds).toBe(result.current.timer?.durationSeconds);
  });
});

describe('useTimer — singleton worker lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();

    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Worker not available');
        }
      },
    );

    __resetForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('multiple hook instances share the same worker lifecycle', () => {
    const { result: result1, unmount: unmount1 } = renderHook(
      () => useTimerWithState('black-tea'),
      { wrapper },
    );
    const { result: result2, unmount: unmount2 } = renderHook(
      () => useTimerWithState('green-tea'),
      { wrapper },
    );

    // Both hooks should work independently
    act(() => {
      result1.current.start();
    });

    expect(result1.current.timer?.status).toBe('running');

    act(() => {
      result2.current.start();
    });

    expect(result2.current.timer?.status).toBe('running');

    unmount1();
    unmount2();
  });

  it('releases worker resources when last consumer unmounts', () => {
    const { result, unmount } = renderHook(
      () => useTimerWithState('black-tea'),
      { wrapper },
    );

    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');

    unmount();

    // After unmount, advancing timers should not cause errors
    act(() => {
      vi.advanceTimersByTime(500);
    });
  });
});

describe('useTimer — Worker success path', () => {
  let mockWorker: {
    postMessage: ReturnType<typeof vi.fn>;
    terminate: ReturnType<typeof vi.fn>;
    onmessage: ((e: MessageEvent) => void) | null;
    onerror: (() => void) | null;
  };
  let WorkerConstructorSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();

    mockWorker = {
      postMessage: vi.fn(),
      terminate: vi.fn(),
      onmessage: null,
      onerror: null,
    };

    WorkerConstructorSpy = vi.fn();

    vi.stubGlobal(
      'Worker',
      class {
        postMessage = mockWorker.postMessage;
        terminate = mockWorker.terminate;
        constructor(url: URL | string, options?: WorkerOptions) {
          WorkerConstructorSpy(url, options);
        }
        set onmessage(handler: ((e: MessageEvent) => void) | null) {
          mockWorker.onmessage = handler;
        }
        get onmessage() {
          return mockWorker.onmessage;
        }
        set onerror(handler: (() => void) | null) {
          mockWorker.onerror = handler;
        }
        get onerror() {
          return mockWorker.onerror;
        }
      },
    );

    __resetForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('constructs Worker with a URL and module type', () => {
    renderHook(() => useTimer('black-tea'), { wrapper });

    expect(WorkerConstructorSpy).toHaveBeenCalledTimes(1);
    const [url, options] = WorkerConstructorSpy.mock.calls[0];
    expect(url).toBeInstanceOf(URL);
    expect(url.href).toContain('timer.worker');
    expect(options).toEqual({ type: 'module' });
  });

  it('sends start command to worker when a timer starts', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    expect(mockWorker.postMessage).toHaveBeenCalledWith({ command: 'start' });
    expect(result.current.timer?.status).toBe('running');
  });

  it('sends stop command to worker when last timer pauses', () => {
    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    act(() => {
      result.current.pause();
    });

    expect(mockWorker.postMessage).toHaveBeenCalledWith({ command: 'stop' });
    expect(result.current.timer?.status).toBe('paused');
  });

  it('processes tick messages from worker', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    const remainingBeforeTick = result.current.timer!.remainingSeconds;

    // Simulate worker tick after time has passed
    vi.setSystemTime(now + 1000);
    act(() => {
      mockWorker.onmessage?.(
        new MessageEvent('message', { data: { type: 'tick', now: now + 1000 } }),
      );
    });

    expect(result.current.timer?.status).toBe('running');
    expect(result.current.timer!.remainingSeconds).toBeLessThan(remainingBeforeTick);
  });

  it('falls back to setInterval when worker errors after creation', () => {
    const now = 1_000_000;
    vi.setSystemTime(now);

    const { result } = renderHook(() => useTimerWithState('black-tea'), { wrapper });

    act(() => {
      result.current.start();
    });

    expect(result.current.timer?.status).toBe('running');

    // Trigger worker error — should fall back
    act(() => {
      mockWorker.onerror?.();
    });

    // The fallback interval should now be active
    vi.setSystemTime(now + 1000);
    act(() => {
      vi.advanceTimersByTime(250);
    });

    // Timer should still be ticking via fallback
    expect(result.current.timer?.status).toBe('running');
  });

  it('terminates worker on full teardown', () => {
    const { unmount } = renderHook(() => useTimer('black-tea'), { wrapper });
    unmount();

    expect(mockWorker.terminate).toHaveBeenCalled();
  });
});
