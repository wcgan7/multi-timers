import type { TimerState } from '../../types/timer';
import { useTimer } from '../../hooks/useTimer';
import { formatTime } from '../../utils/formatTime';

/** Props for the {@link TimerCell} component. */
export interface TimerCellProps {
  /** The timer state to render. */
  timer: TimerState;
}

/**
 * Interactive timer cell rendered inside the {@link TimerGrid}.
 *
 * - **Click** toggles start / pause.
 * - **Double-click** resets the timer to its full duration.
 *
 * Displays the timer label and remaining time in `mm:ss` format.
 */
export function TimerCell({ timer }: TimerCellProps) {
  const { toggleStartPause, reset } = useTimer(timer.id);

  return (
    <div
      data-testid={`timer-cell-${timer.id}`}
      style={{ color: timer.color }}
      onClick={toggleStartPause}
      onDoubleClick={reset}
    >
      {timer.label}
      <span data-testid={`timer-time-${timer.id}`}>
        {formatTime(timer.remainingSeconds)}
      </span>
    </div>
  );
}
