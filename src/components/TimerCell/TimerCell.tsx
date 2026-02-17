import type { TimerState } from '../../types/timer';

/** Props for the {@link TimerCell} component. */
export interface TimerCellProps {
  /** The timer state to render. */
  timer: TimerState;
}

/**
 * Placeholder cell rendered inside the {@link TimerGrid}.
 *
 * Displays the timer label and remaining seconds as a minimal stand-in
 * until the full interactive implementation is wired up.
 */
export function TimerCell({ timer }: TimerCellProps) {
  return (
    <div
      data-testid={`timer-cell-${timer.id}`}
      style={{ color: timer.color }}
    >
      {timer.label}
    </div>
  );
}
