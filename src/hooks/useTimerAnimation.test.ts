// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimerAnimation } from './useTimerAnimation';

describe('useTimerAnimation', () => {
  let rafCallbacks: Array<(time: number) => void>;
  let originalRaf: typeof globalThis.requestAnimationFrame;
  let originalCaf: typeof globalThis.cancelAnimationFrame;
  let nextRafId: number;

  beforeEach(() => {
    rafCallbacks = [];
    nextRafId = 1;

    originalRaf = globalThis.requestAnimationFrame;
    originalCaf = globalThis.cancelAnimationFrame;

    globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.push(cb);
      return id;
    }) as unknown as typeof globalThis.requestAnimationFrame;

    globalThis.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCaf;
    vi.restoreAllMocks();
  });

  /** Flush the most recent rAF callback with a given timestamp. */
  function flushRaf(time: number) {
    const cb = rafCallbacks.pop();
    if (cb) {
      act(() => cb(time));
    }
  }

  it('returns 1.0 when remaining equals total', () => {
    const { result } = renderHook(() => useTimerAnimation(60, 60));
    expect(result.current).toBeCloseTo(1.0, 5);
  });

  it('returns 0.0 when remaining is 0', () => {
    const { result } = renderHook(() => useTimerAnimation(0, 60));
    expect(result.current).toBeCloseTo(0.0, 5);
  });

  it('returns 0.5 when remaining is half of total', () => {
    const { result } = renderHook(() => useTimerAnimation(30, 60));
    expect(result.current).toBeCloseTo(0.5, 5);
  });

  it('returns 0 when totalDurationSeconds is 0 (guard)', () => {
    const { result } = renderHook(() => useTimerAnimation(10, 0));
    expect(result.current).toBe(0);
  });

  it('clamps progress to 0 when remaining is negative', () => {
    const { result } = renderHook(() => useTimerAnimation(-5, 60));
    expect(result.current).toBeCloseTo(0.0, 5);
  });

  it('clamps progress to 1 when remaining exceeds total', () => {
    const { result } = renderHook(() => useTimerAnimation(120, 60));
    expect(result.current).toBeCloseTo(1.0, 5);
  });

  it('interpolates smoothly between ticks via rAF', () => {
    const now = performance.now();
    vi.spyOn(performance, 'now').mockReturnValue(now);

    const { result } = renderHook(() => useTimerAnimation(60, 60));

    // Initial snap: 60/60 = 1.0
    expect(result.current).toBeCloseTo(1.0, 5);

    // Simulate 0.5 seconds of wall-clock elapsed via rAF callback
    flushRaf(now + 500);

    // After 0.5s interpolation: (60 - 0.5) / 60 ≈ 0.9917
    expect(result.current).toBeCloseTo(59.5 / 60, 3);
  });

  it('snaps to correct value when remainingSeconds changes', () => {
    const { result, rerender } = renderHook(
      ({ remaining, total }) => useTimerAnimation(remaining, total),
      { initialProps: { remaining: 60, total: 60 } },
    );

    expect(result.current).toBeCloseTo(1.0, 5);

    // Worker tick: remaining jumps to 30
    rerender({ remaining: 30, total: 60 });
    expect(result.current).toBeCloseTo(0.5, 5);
  });

  it('calls cancelAnimationFrame on unmount', () => {
    const { unmount } = renderHook(() => useTimerAnimation(60, 60));
    unmount();
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
  });

  it('calls cancelAnimationFrame when deps change', () => {
    const { rerender } = renderHook(
      ({ remaining, total }) => useTimerAnimation(remaining, total),
      { initialProps: { remaining: 60, total: 60 } },
    );

    rerender({ remaining: 59, total: 60 });

    // The cleanup from the previous effect should have cancelled the old rAF
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalled();
  });

  it('requests animation frames when running', () => {
    renderHook(() => useTimerAnimation(60, 60));
    expect(globalThis.requestAnimationFrame).toHaveBeenCalled();
  });

  it('does not request animation frames when total is 0', () => {
    renderHook(() => useTimerAnimation(10, 0));
    expect(globalThis.requestAnimationFrame).not.toHaveBeenCalled();
  });
});
