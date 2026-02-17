/** Configuration for a single timer. */
export interface TimerConfig {
  /** Unique identifier for the timer. */
  id: string;
  /** Display label (e.g. "Black Tea"). */
  label: string;
  /** Total duration in seconds. */
  durationSeconds: number;
  /** CSS color string used for the timer ring. */
  color: string;
}

/** Status a timer can be in during its lifecycle. */
export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished';

/** Runtime state for a timer, extending its static config. */
export interface TimerState extends TimerConfig {
  /** Current lifecycle status. */
  status: TimerStatus;
  /** Seconds left on the countdown. */
  remainingSeconds: number;
  /** Unix-ms timestamp when the timer will finish, or null when not running. */
  endTimestamp: number | null;
}

/**
 * Union of all actions that can be dispatched to the timer reducer.
 *
 * TICK carries a pre-computed `remainingSeconds` value calculated by the
 * caller (typically {@link useTimer}) from `endTimestamp - Date.now()`.
 * The reducer applies this value directly rather than recomputing it,
 * keeping the reducer pure and time-independent.
 */
export type TimerAction =
  | { type: 'START'; id: string }
  | { type: 'PAUSE'; id: string }
  | { type: 'RESET'; id: string }
  | { type: 'TICK'; id: string; remainingSeconds: number }
  | { type: 'FINISH'; id: string }
  | { type: 'UPDATE_SETTINGS'; id: string; settings: Partial<TimerConfig> };
