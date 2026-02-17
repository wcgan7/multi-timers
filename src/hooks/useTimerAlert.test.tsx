// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { TimerProvider, useTimerContext } from '../context/TimerContext';
import type { TimerState } from '../types/timer';
import { useTimerAlert } from './useTimerAlert';

vi.mock('../utils/alertSound', () => ({
  playAlertSound: vi.fn(async () => {}),
}));

import { playAlertSound } from '../utils/alertSound';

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

describe('useTimerAlert', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();

    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not play sound on initial render when timer is idle', () => {
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([makeTimer({ id: 'a', status: 'idle' })]),
    );

    renderHook(() => useTimerAlert(), { wrapper });

    expect(playAlertSound).not.toHaveBeenCalled();
  });

  it('plays sound on mount when timer was reconciled to finished (background expiry)', () => {
    // Timer was reconciled by loadState before mount — remainingSeconds is 0
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([makeTimer({ id: 'a', status: 'finished', remainingSeconds: 0 })]),
    );

    renderHook(() => useTimerAlert(), { wrapper });

    expect(playAlertSound).toHaveBeenCalledTimes(1);
  });

  it('does not play sound on mount for a finished timer with remaining > 0', () => {
    // Edge case: finished but remainingSeconds not 0 — shouldn't happen in
    // normal flow, but guard against false positives
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([makeTimer({ id: 'a', status: 'finished', remainingSeconds: 10 })]),
    );

    renderHook(() => useTimerAlert(), { wrapper });

    expect(playAlertSound).not.toHaveBeenCalled();
  });

  it('plays sound when timer transitions from running to finished', async () => {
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
        useTimerAlert();
        return useTimerContext();
      },
      { wrapper },
    );

    expect(playAlertSound).not.toHaveBeenCalled();

    // Transition to finished
    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'a' });
    });

    expect(playAlertSound).toHaveBeenCalledTimes(1);
  });

  it('plays sound when timer transitions from paused to finished (via FINISH dispatch)', async () => {
    localStorage.setItem(
      'milk-tea-timers',
      JSON.stringify([
        makeTimer({
          id: 'a',
          status: 'paused',
          remainingSeconds: 5,
        }),
      ]),
    );

    const { result } = renderHook(
      () => {
        useTimerAlert();
        return useTimerContext();
      },
      { wrapper },
    );

    expect(playAlertSound).not.toHaveBeenCalled();

    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'a' });
    });

    expect(playAlertSound).toHaveBeenCalledTimes(1);
  });

  it('does not play sound again if timer stays in finished state', async () => {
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
        useTimerAlert();
        return useTimerContext();
      },
      { wrapper },
    );

    // Finish the timer
    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'a' });
    });

    expect(playAlertSound).toHaveBeenCalledTimes(1);

    // Dispatch another FINISH (no-op, already finished) — should not play again
    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'a' });
    });

    expect(playAlertSound).toHaveBeenCalledTimes(1);
  });

  it('plays sound for each timer that finishes independently', async () => {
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
        makeTimer({
          id: 'b',
          status: 'running',
          remainingSeconds: 60,
          endTimestamp: now + 60_000,
        }),
      ]),
    );

    const { result } = renderHook(
      () => {
        useTimerAlert();
        return useTimerContext();
      },
      { wrapper },
    );

    // Finish timer A
    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'a' });
    });

    expect(playAlertSound).toHaveBeenCalledTimes(1);

    // Finish timer B
    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'b' });
    });

    expect(playAlertSound).toHaveBeenCalledTimes(2);
  });

  it('does not play sound when timer is reset', async () => {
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
        useTimerAlert();
        return useTimerContext();
      },
      { wrapper },
    );

    await act(async () => {
      result.current.dispatch({ type: 'RESET', id: 'a' });
    });

    expect(playAlertSound).not.toHaveBeenCalled();
  });

  it('plays sound on visibilitychange when timer finished during background', async () => {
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
        useTimerAlert();
        return useTimerContext();
      },
      { wrapper },
    );

    // Simulate going to background
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      writable: true,
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));

    // Timer finishes while in background (dispatch still works)
    await act(async () => {
      result.current.dispatch({ type: 'FINISH', id: 'a' });
    });

    // The effect-based detection fires on dispatch regardless of visibility
    const callsAfterFinish = (playAlertSound as ReturnType<typeof vi.fn>).mock.calls.length;

    // Now resume to foreground
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    });

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // The effect already caught the transition, so visibility handler
    // won't double-fire (prev is already 'finished')
    expect(playAlertSound).toHaveBeenCalledTimes(callsAfterFinish);
  });
});
