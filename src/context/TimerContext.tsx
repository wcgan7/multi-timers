import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  type ReactNode,
} from 'react';
import type {
  TimerState,
  TimerAction,
} from '../types/timer';
import { DEFAULT_PRESETS } from '../data/presets';

const STORAGE_KEY = 'milk-tea-timers';

// --- Reducer ---

/**
 * Pure reducer handling all {@link TimerAction} cases for the timer list.
 *
 * - **START** – sets `endTimestamp` from `Date.now() + remainingSeconds * 1000`.
 * - **PAUSE** – computes `remainingSeconds` from `endTimestamp - Date.now()`, clears `endTimestamp`.
 * - **RESET** – restores full `durationSeconds` and sets status to `'idle'`.
 * - **TICK** – recomputes `remainingSeconds` from the absolute `endTimestamp`.
 * - **FINISH** – sets status to `'finished'` and `remainingSeconds` to `0`.
 * - **UPDATE_SETTINGS** – merges partial {@link TimerConfig}; syncs `remainingSeconds` when idle.
 */
function timerReducer(state: TimerState[], action: TimerAction): TimerState[] {
  return state.map((timer) => {
    if (timer.id !== action.id) return timer;

    switch (action.type) {
      case 'START': {
        return {
          ...timer,
          status: 'running',
          endTimestamp: Date.now() + timer.remainingSeconds * 1000,
        };
      }
      case 'PAUSE': {
        const remaining =
          timer.endTimestamp !== null
            ? Math.ceil((timer.endTimestamp - Date.now()) / 1000)
            : timer.remainingSeconds;
        return {
          ...timer,
          status: 'paused',
          remainingSeconds: Math.max(0, remaining),
          endTimestamp: null,
        };
      }
      case 'RESET': {
        return {
          ...timer,
          status: 'idle',
          remainingSeconds: timer.durationSeconds,
          endTimestamp: null,
        };
      }
      case 'TICK': {
        if (timer.status !== 'running' || timer.endTimestamp === null) {
          return timer;
        }
        const remaining = Math.ceil(
          (timer.endTimestamp - Date.now()) / 1000,
        );
        return {
          ...timer,
          remainingSeconds: Math.max(0, remaining),
        };
      }
      case 'FINISH': {
        return {
          ...timer,
          status: 'finished',
          remainingSeconds: 0,
          endTimestamp: null,
        };
      }
      case 'UPDATE_SETTINGS': {
        const updated = { ...timer, ...action.settings };
        // If duration changed and timer is idle, sync remaining to new duration
        if (
          action.settings.durationSeconds !== undefined &&
          timer.status === 'idle'
        ) {
          updated.remainingSeconds = action.settings.durationSeconds;
        }
        return updated;
      }
    }
  });
}

// --- Persistence ---

/** Build the default timer list from {@link DEFAULT_PRESETS}. */
function createInitialState(): TimerState[] {
  return DEFAULT_PRESETS.map((preset) => ({
    ...preset,
    status: 'idle' as const,
    remainingSeconds: preset.durationSeconds,
    endTimestamp: null,
  }));
}

/**
 * Reconcile a persisted timer against the current wall-clock time.
 *
 * - Running timer with `endTimestamp` in the past → marked `'finished'`.
 * - Running timer with `endTimestamp` in the future → `remainingSeconds` recomputed.
 * - Paused timer with a stale `endTimestamp` → `endTimestamp` cleared.
 * - All other timers pass through unchanged.
 */
function reconcileTimer(timer: TimerState): TimerState {
  if (timer.status === 'running' && timer.endTimestamp !== null) {
    if (timer.endTimestamp <= Date.now()) {
      return {
        ...timer,
        status: 'finished',
        remainingSeconds: 0,
        endTimestamp: null,
      };
    }
    return {
      ...timer,
      remainingSeconds: Math.ceil(
        (timer.endTimestamp - Date.now()) / 1000,
      ),
    };
  }

  // Paused timers should never have an endTimestamp, but clear it if stale
  if (timer.status === 'paused' && timer.endTimestamp !== null) {
    return {
      ...timer,
      endTimestamp: null,
    };
  }

  return timer;
}

function loadState(): TimerState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();

    const parsed: TimerState[] = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createInitialState();
    }

    return parsed.map(reconcileTimer);
  } catch {
    return createInitialState();
  }
}

function saveState(timers: TimerState[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(timers));
  } catch {
    // Storage full or unavailable — silently ignore
  }
}

// --- Context ---

/** Value exposed by {@link TimerProvider} via React context. */
interface TimerContextValue {
  /** Current list of all timer states. */
  timers: TimerState[];
  /** Dispatch a {@link TimerAction} to mutate timer state. */
  dispatch: React.Dispatch<TimerAction>;
}

const TimerContext = createContext<TimerContextValue | null>(null);

/**
 * Provides timer state and dispatch to the component tree.
 *
 * Wraps `useReducer` with {@link timerReducer}, initializing from localStorage
 * (or {@link DEFAULT_PRESETS} on first load). Persists the full timer list to
 * localStorage on every state change.
 */
export function TimerProvider({ children }: { children: ReactNode }) {
  const [timers, dispatch] = useReducer(timerReducer, null, loadState);

  useEffect(() => {
    saveState(timers);
  }, [timers]);

  return (
    <TimerContext.Provider value={{ timers, dispatch }}>
      {children}
    </TimerContext.Provider>
  );
}

/**
 * Access the timer context value.
 *
 * @throws {Error} If called outside of a {@link TimerProvider}.
 */
export function useTimerContext(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (ctx === null) {
    throw new Error('useTimerContext must be used within a TimerProvider');
  }
  return ctx;
}

export { timerReducer, loadState, createInitialState, reconcileTimer };
