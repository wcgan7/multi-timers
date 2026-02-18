// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { TimerProvider, useTimerContext } from '../context/TimerContext';
import type { TimerState } from '../types/timer';
import { useWakeLock } from './useWakeLock';

function wrapper({ children }: { children: ReactNode }) {
  return <TimerProvider>{children}</TimerProvider>;
}

/** Create a minimal timer state for localStorage seeding. */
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

/** Shared mock for `WakeLockSentinel` instances. */
function makeSentinel(): WakeLockSentinel {
  let releasedState = false;
  return {
    get released() {
      return releasedState;
    },
    type: 'screen' as const,
    release: vi.fn(async () => {
      releasedState = true;
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
    onrelease: null,
  };
}

describe('useWakeLock', () => {
  let mockRequest: ReturnType<typeof vi.fn>;
  let sentinel: WakeLockSentinel;

  beforeEach(() => {
    localStorage.clear();
    sentinel = makeSentinel();
    mockRequest = vi.fn(async () => sentinel);

    // Stub navigator.wakeLock
    Object.defineProperty(navigator, 'wakeLock', {
      value: { request: mockRequest },
      configurable: true,
      writable: true,
    });

    // Ensure visibilityState starts as 'visible'
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not acquire wake lock when all timers are idle', () => {
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([makeTimer({ id: 'a', status: 'idle' })]),
    );

    renderHook(() => useWakeLock(), { wrapper });

    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('acquires wake lock when a timer is running', async () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    renderHook(() => useWakeLock(), { wrapper });

    // flush microtasks for the async acquireWakeLock
    await act(async () => {});

    expect(mockRequest).toHaveBeenCalledWith('screen');
  });

  it('releases wake lock when all timers stop running', async () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    // Render both useWakeLock and useTimerContext so we can dispatch
    const { result } = renderHook(
      () => {
        useWakeLock();
        return useTimerContext();
      },
      { wrapper },
    );

    await act(async () => {});
    expect(mockRequest).toHaveBeenCalledTimes(1);

    // Dispatch RESET to move the timer to 'idle'
    await act(async () => {
      result.current.dispatch({ type: 'RESET', id: 'a' });
    });

    // Flush microtasks for the async releaseWakeLock
    await act(async () => {});

    expect(sentinel.release).toHaveBeenCalled();
  });

  it('releases wake lock on unmount', async () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    const { unmount } = renderHook(() => useWakeLock(), { wrapper });

    await act(async () => {});
    expect(mockRequest).toHaveBeenCalledTimes(1);

    unmount();

    expect(sentinel.release).toHaveBeenCalled();
  });

  it('re-acquires wake lock on visibilitychange → visible', async () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    renderHook(() => useWakeLock(), { wrapper });

    await act(async () => {});
    expect(mockRequest).toHaveBeenCalledTimes(1);

    // Simulate sentinel being auto-released when page went hidden
    // The getter-based mock tracks this automatically via release()
    const newSentinel = makeSentinel();
    mockRequest.mockResolvedValueOnce(newSentinel);

    // Mark original sentinel as released (simulating browser auto-release)
    Object.defineProperty(sentinel, 'released', {
      value: true,
      writable: false,
      configurable: true,
    });

    await act(async () => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Should have re-acquired
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('does not re-acquire on visibilitychange when no timers are running', async () => {
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([makeTimer({ id: 'a', status: 'idle' })]),
    );

    renderHook(() => useWakeLock(), { wrapper });

    await act(async () => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('does not re-acquire on visibilitychange → hidden', async () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    renderHook(() => useWakeLock(), { wrapper });

    await act(async () => {});
    expect(mockRequest).toHaveBeenCalledTimes(1);

    await act(async () => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        writable: true,
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Should not have requested again
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('cleans up visibilitychange listener on unmount', () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener');

    const { unmount } = renderHook(() => useWakeLock(), { wrapper });
    unmount();

    expect(removeSpy).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
  });

  it('handles request failure gracefully', async () => {
    mockRequest.mockRejectedValueOnce(new DOMException('Not allowed'));

    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    // Should not throw
    renderHook(() => useWakeLock(), { wrapper });

    await act(async () => {});
    expect(mockRequest).toHaveBeenCalledWith('screen');
  });

  it('handles release failure gracefully', async () => {
    const failingSentinel = makeSentinel();
    (failingSentinel.release as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new DOMException('Already released'),
    );
    mockRequest.mockResolvedValueOnce(failingSentinel);

    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    const { unmount } = renderHook(() => useWakeLock(), { wrapper });

    await act(async () => {});

    // Should not throw during unmount
    unmount();
  });

  it('does not acquire wake lock when all timers are paused', () => {
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([makeTimer({ id: 'a', status: 'paused', remainingSeconds: 30 })]),
    );

    renderHook(() => useWakeLock(), { wrapper });

    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('releases wake lock when a running timer is paused', async () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    const { result } = renderHook(
      () => {
        useWakeLock();
        return useTimerContext();
      },
      { wrapper },
    );

    await act(async () => {});
    expect(mockRequest).toHaveBeenCalledTimes(1);

    // Pause the timer
    await act(async () => {
      result.current.dispatch({ type: 'PAUSE', id: 'a' });
    });

    await act(async () => {});

    expect(sentinel.release).toHaveBeenCalled();
  });

  it('cancels in-flight acquire when timer stops before request resolves', async () => {
    // Create a deferred promise so we control when the request resolves
    let resolveRequest!: (s: WakeLockSentinel) => void;
    const deferredSentinel = makeSentinel();
    mockRequest.mockReturnValueOnce(
      new Promise<WakeLockSentinel>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    const { result } = renderHook(
      () => {
        useWakeLock();
        return useTimerContext();
      },
      { wrapper },
    );

    // The request was called but hasn't resolved yet
    expect(mockRequest).toHaveBeenCalledTimes(1);

    // Stop the timer before the request resolves — this sets cancelled = true
    await act(async () => {
      result.current.dispatch({ type: 'RESET', id: 'a' });
    });

    // Now resolve the deferred request — the sentinel should be immediately released
    // because the cancelled flag was set by the effect cleanup
    await act(async () => {
      resolveRequest(deferredSentinel);
    });

    expect(deferredSentinel.release).toHaveBeenCalled();
  });
});

describe('useWakeLock — unsupported browser', () => {
  beforeEach(() => {
    localStorage.clear();
    // Remove wakeLock from navigator
    Object.defineProperty(navigator, 'wakeLock', {
      value: undefined,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does nothing when Wake Lock API is not available', () => {
    const now = Date.now();
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'running',
          remainingSeconds: 30,
          endTimestamp: now + 30_000,
        }),
      ]),
    );

    // Should not throw
    const { unmount } = renderHook(() => useWakeLock(), { wrapper });
    unmount();
  });
});
