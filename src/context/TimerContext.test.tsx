// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  TimerProvider,
  useTimerContext,
  timerReducer,
  createInitialState,
  reconcileTimer,
} from './TimerContext';
import type { TimerState } from '../types/timer';
import { DEFAULT_PRESETS } from '../data/presets';

function wrapper({ children }: { children: ReactNode }) {
  return <TimerProvider>{children}</TimerProvider>;
}

function makeTimer(overrides: Partial<TimerState> = {}): TimerState {
  return {
    id: 'test',
    label: 'Test',
    durationSeconds: 60,
    color: '#000',
    status: 'idle',
    remainingSeconds: 60,
    endTimestamp: null,
    ...overrides,
  };
}

describe('timerReducer', () => {
  it('START sets endTimestamp and status to running', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const state = [makeTimer({ id: 'a', remainingSeconds: 30 })];
    const result = timerReducer(state, { type: 'START', id: 'a' });

    expect(result[0].status).toBe('running');
    expect(result[0].endTimestamp).toBe(now + 30 * 1000);

    vi.restoreAllMocks();
  });

  it('PAUSE computes remaining from endTimestamp and clears it', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        endTimestamp: now + 15000, // 15s left
      }),
    ];
    const result = timerReducer(state, { type: 'PAUSE', id: 'a' });

    expect(result[0].status).toBe('paused');
    expect(result[0].remainingSeconds).toBe(15);
    expect(result[0].endTimestamp).toBeNull();

    vi.restoreAllMocks();
  });

  it('PAUSE uses Math.ceil so 14.6s left shows as 15', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        endTimestamp: now + 14600, // 14.6s
      }),
    ];
    const result = timerReducer(state, { type: 'PAUSE', id: 'a' });

    expect(result[0].remainingSeconds).toBe(15);

    vi.restoreAllMocks();
  });

  it('PAUSE clamps remaining to 0 when endTimestamp is in the past', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        endTimestamp: now - 5000,
      }),
    ];
    const result = timerReducer(state, { type: 'PAUSE', id: 'a' });

    expect(result[0].remainingSeconds).toBe(0);

    vi.restoreAllMocks();
  });

  it('RESET restores full duration and sets status to idle', () => {
    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        remainingSeconds: 10,
        durationSeconds: 60,
        endTimestamp: Date.now() + 10000,
      }),
    ];
    const result = timerReducer(state, { type: 'RESET', id: 'a' });

    expect(result[0].status).toBe('idle');
    expect(result[0].remainingSeconds).toBe(60);
    expect(result[0].endTimestamp).toBeNull();
  });

  it('TICK updates remainingSeconds from endTimestamp', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        endTimestamp: now + 25400, // 25.4s -> ceil = 26
      }),
    ];
    const result = timerReducer(state, { type: 'TICK', id: 'a' });

    expect(result[0].remainingSeconds).toBe(26);

    vi.restoreAllMocks();
  });

  it('TICK is a no-op for non-running timers', () => {
    const state = [makeTimer({ id: 'a', status: 'paused' })];
    const result = timerReducer(state, { type: 'TICK', id: 'a' });

    expect(result[0]).toBe(state[0]);
  });

  it('FINISH sets status to finished and remaining to 0', () => {
    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        remainingSeconds: 5,
        endTimestamp: Date.now() + 5000,
      }),
    ];
    const result = timerReducer(state, { type: 'FINISH', id: 'a' });

    expect(result[0].status).toBe('finished');
    expect(result[0].remainingSeconds).toBe(0);
    expect(result[0].endTimestamp).toBeNull();
  });

  it('UPDATE_SETTINGS merges partial TimerConfig', () => {
    const state = [makeTimer({ id: 'a', label: 'Old', color: '#000' })];
    const result = timerReducer(state, {
      type: 'UPDATE_SETTINGS',
      id: 'a',
      settings: { label: 'New', color: '#fff' },
    });

    expect(result[0].label).toBe('New');
    expect(result[0].color).toBe('#fff');
  });

  it('UPDATE_SETTINGS syncs remainingSeconds when duration changes on idle timer', () => {
    const state = [
      makeTimer({ id: 'a', durationSeconds: 60, remainingSeconds: 60 }),
    ];
    const result = timerReducer(state, {
      type: 'UPDATE_SETTINGS',
      id: 'a',
      settings: { durationSeconds: 120 },
    });

    expect(result[0].durationSeconds).toBe(120);
    expect(result[0].remainingSeconds).toBe(120);
  });

  it('UPDATE_SETTINGS does not sync remainingSeconds on a running timer', () => {
    const state = [
      makeTimer({
        id: 'a',
        status: 'running',
        durationSeconds: 60,
        remainingSeconds: 30,
      }),
    ];
    const result = timerReducer(state, {
      type: 'UPDATE_SETTINGS',
      id: 'a',
      settings: { durationSeconds: 120 },
    });

    expect(result[0].durationSeconds).toBe(120);
    expect(result[0].remainingSeconds).toBe(30);
  });

  it('does not modify timers with non-matching id', () => {
    const state = [makeTimer({ id: 'a' }), makeTimer({ id: 'b' })];
    const result = timerReducer(state, { type: 'START', id: 'a' });

    expect(result[1]).toBe(state[1]);
  });
});

describe('reconcileTimer', () => {
  it('marks running timer as finished when endTimestamp is in the past', () => {
    const timer = makeTimer({
      status: 'running',
      endTimestamp: Date.now() - 5000,
    });
    const result = reconcileTimer(timer);

    expect(result.status).toBe('finished');
    expect(result.remainingSeconds).toBe(0);
    expect(result.endTimestamp).toBeNull();
  });

  it('recomputes remaining for running timer with future endTimestamp', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const timer = makeTimer({
      status: 'running',
      endTimestamp: now + 20000,
    });
    const result = reconcileTimer(timer);

    expect(result.remainingSeconds).toBe(20);
    expect(result.status).toBe('running');

    vi.restoreAllMocks();
  });

  it('clears stale endTimestamp on paused timers', () => {
    const timer = makeTimer({
      status: 'paused',
      remainingSeconds: 30,
      endTimestamp: Date.now() - 100000, // stale
    });
    const result = reconcileTimer(timer);

    expect(result.endTimestamp).toBeNull();
    expect(result.remainingSeconds).toBe(30);
    expect(result.status).toBe('paused');
  });

  it('returns idle timers unchanged', () => {
    const timer = makeTimer({ status: 'idle' });
    const result = reconcileTimer(timer);

    expect(result).toBe(timer);
  });
});

describe('createInitialState', () => {
  it('creates a TimerState for each default preset', () => {
    const state = createInitialState();

    expect(state).toHaveLength(DEFAULT_PRESETS.length);
    state.forEach((timer, i) => {
      expect(timer.id).toBe(DEFAULT_PRESETS[i].id);
      expect(timer.label).toBe(DEFAULT_PRESETS[i].label);
      expect(timer.durationSeconds).toBe(DEFAULT_PRESETS[i].durationSeconds);
      expect(timer.color).toBe(DEFAULT_PRESETS[i].color);
      expect(timer.status).toBe('idle');
      expect(timer.remainingSeconds).toBe(DEFAULT_PRESETS[i].durationSeconds);
      expect(timer.endTimestamp).toBeNull();
    });
  });
});

describe('TimerProvider + useTimerContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('throws when useTimerContext is used outside provider', () => {
    expect(() => {
      renderHook(() => useTimerContext());
    }).toThrow('useTimerContext must be used within a TimerProvider');
  });

  it('provides initial timers from default presets', () => {
    const { result } = renderHook(() => useTimerContext(), { wrapper });

    expect(result.current.timers).toHaveLength(DEFAULT_PRESETS.length);
    expect(result.current.timers[0].id).toBe('black-tea');
    expect(result.current.timers[0].status).toBe('idle');
  });

  it('dispatches START and updates timer state', () => {
    const now = 1000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const { result } = renderHook(() => useTimerContext(), { wrapper });

    act(() => {
      result.current.dispatch({ type: 'START', id: 'black-tea' });
    });

    const timer = result.current.timers.find((t) => t.id === 'black-tea')!;
    expect(timer.status).toBe('running');
    expect(timer.endTimestamp).toBe(now + 180 * 1000);

    vi.restoreAllMocks();
  });

  it('persists state to localStorage on change', () => {
    const { result } = renderHook(() => useTimerContext(), { wrapper });

    act(() => {
      result.current.dispatch({ type: 'START', id: 'black-tea' });
    });

    const stored = JSON.parse(localStorage.getItem('milk-tea-timers')!);
    expect(stored).toHaveLength(DEFAULT_PRESETS.length);
    const blackTea = stored.find((t: TimerState) => t.id === 'black-tea');
    expect(blackTea.status).toBe('running');
  });

  it('restores state from localStorage on mount', () => {
    const saved: TimerState[] = [
      makeTimer({
        id: 'custom',
        status: 'paused',
        remainingSeconds: 45,
        durationSeconds: 60,
      }),
    ];
    localStorage.setItem('milk-tea-timers', JSON.stringify(saved));

    const { result } = renderHook(() => useTimerContext(), { wrapper });

    expect(result.current.timers).toHaveLength(1);
    expect(result.current.timers[0].id).toBe('custom');
    expect(result.current.timers[0].status).toBe('paused');
    expect(result.current.timers[0].remainingSeconds).toBe(45);
  });

  it('reconciles running timers from localStorage with expired endTimestamp', () => {
    const saved: TimerState[] = [
      makeTimer({
        id: 'expired',
        status: 'running',
        endTimestamp: Date.now() - 10000,
        remainingSeconds: 30,
      }),
    ];
    localStorage.setItem('milk-tea-timers', JSON.stringify(saved));

    const { result } = renderHook(() => useTimerContext(), { wrapper });

    expect(result.current.timers[0].status).toBe('finished');
    expect(result.current.timers[0].remainingSeconds).toBe(0);
  });

  it('falls back to initial state when localStorage has invalid data', () => {
    localStorage.setItem('milk-tea-timers', 'not-json');

    const { result } = renderHook(() => useTimerContext(), { wrapper });

    expect(result.current.timers).toHaveLength(DEFAULT_PRESETS.length);
  });
});
