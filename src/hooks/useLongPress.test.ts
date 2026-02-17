// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useLongPress } from './useLongPress';

/** Helper to create a minimal synthetic PointerEvent. */
function pointer(x: number, y: number): ReactPointerEvent {
  return { clientX: x, clientY: y } as ReactPointerEvent;
}

describe('useLongPress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns onPointerDown, onPointerUp, and onPointerMove handlers', () => {
    const { result } = renderHook(() =>
      useLongPress({ onLongPress: vi.fn() }),
    );

    expect(result.current).toHaveProperty('onPointerDown');
    expect(result.current).toHaveProperty('onPointerUp');
    expect(result.current).toHaveProperty('onPointerMove');
  });

  it('fires onLongPress after the default 500ms threshold', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress({ onLongPress }));

    act(() => result.current.onPointerDown(pointer(100, 100)));
    expect(onLongPress).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(500));
    expect(onLongPress).toHaveBeenCalledOnce();
  });

  it('does not fire onLongPress if pointer is released early', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress({ onLongPress }));

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => vi.advanceTimersByTime(300));
    act(() => result.current.onPointerUp(pointer(100, 100)));
    act(() => vi.advanceTimersByTime(500));

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('fires onPress on short tap when provided', () => {
    const onLongPress = vi.fn();
    const onPress = vi.fn();
    const { result } = renderHook(() =>
      useLongPress({ onLongPress, onPress }),
    );

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => vi.advanceTimersByTime(200));
    act(() => result.current.onPointerUp(pointer(100, 100)));

    expect(onPress).toHaveBeenCalledOnce();
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('does not fire onPress after a long-press', () => {
    const onLongPress = vi.fn();
    const onPress = vi.fn();
    const { result } = renderHook(() =>
      useLongPress({ onLongPress, onPress }),
    );

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => vi.advanceTimersByTime(500));
    act(() => result.current.onPointerUp(pointer(100, 100)));

    expect(onLongPress).toHaveBeenCalledOnce();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('cancels on pointer move beyond tolerance', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress({ onLongPress }));

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => result.current.onPointerMove(pointer(115, 100))); // 15px > 10px
    act(() => vi.advanceTimersByTime(500));

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('does not cancel on small movements within tolerance', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress({ onLongPress }));

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => result.current.onPointerMove(pointer(105, 103))); // ~5.8px < 10px
    act(() => vi.advanceTimersByTime(500));

    expect(onLongPress).toHaveBeenCalledOnce();
  });

  it('respects a custom threshold', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() =>
      useLongPress({ onLongPress, threshold: 1000 }),
    );

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => vi.advanceTimersByTime(500));
    expect(onLongPress).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(500));
    expect(onLongPress).toHaveBeenCalledOnce();
  });

  it('respects a custom moveTolerance', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() =>
      useLongPress({ onLongPress, moveTolerance: 5 }),
    );

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => result.current.onPointerMove(pointer(107, 100))); // 7px > 5px
    act(() => vi.advanceTimersByTime(500));

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('does not fire onPress when move cancels the gesture', () => {
    const onLongPress = vi.fn();
    const onPress = vi.fn();
    const { result } = renderHook(() =>
      useLongPress({ onLongPress, onPress }),
    );

    act(() => result.current.onPointerDown(pointer(100, 100)));
    act(() => result.current.onPointerMove(pointer(120, 100))); // cancel
    act(() => result.current.onPointerUp(pointer(120, 100)));

    expect(onPress).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
  });
});
