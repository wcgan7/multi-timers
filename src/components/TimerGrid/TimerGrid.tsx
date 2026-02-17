import { useTimerContext } from '../../context/TimerContext';
import { TimerCell } from '../TimerCell';
import styles from './TimerGrid.module.css';

/**
 * Responsive CSS Grid container that renders a {@link TimerCell} for each timer.
 *
 * Layout breakpoints:
 * - **Default** (>768 px): 3 columns (3×2 grid).
 * - **Tablet** (≤768 px): 2 columns (2×3 grid).
 * - **Mobile** (≤480 px): 1 column (1×6 stacked).
 *
 * Each cell maintains a square aspect ratio via `aspect-ratio: 1`.
 * The grid is horizontally centered with `max-width` and auto margins.
 */
export function TimerGrid() {
  const { timers } = useTimerContext();

  return (
    <div className={styles.grid}>
      {timers.map((timer) => (
        <div key={timer.id} className={styles.cell}>
          <TimerCell timer={timer} />
        </div>
      ))}
    </div>
  );
}
