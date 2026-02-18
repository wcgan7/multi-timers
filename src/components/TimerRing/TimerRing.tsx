import styles from './TimerRing.module.css';

/** Props for the {@link TimerRing} component. */
export interface TimerRingProps {
  /**
   * Progress value where 0 means empty and 1 means full.
   * Values outside 0–1 are clamped internally.
   */
  progress: number;
  /** CSS color string for the progress arc (e.g. `"#4caf50"`, `"hsl(120,60%,50%)"`) . */
  color: string;
  /**
   * Diameter of the SVG in pixels.
   * @defaultValue 120
   */
  size?: number;
  /**
   * Width of the ring stroke in pixels.
   * @defaultValue 8
   */
  strokeWidth?: number;
  /**
   * When `true`, applies a repeating scale-pulse and glow animation to
   * attract attention for a finished timer.
   * @defaultValue false
   */
  finished?: boolean;
}

/**
 * Pure presentational SVG ring that visualises timer progress.
 *
 * Renders two concentric circles:
 * 1. A muted background **track** circle.
 * 2. A foreground **progress arc** driven by `stroke-dashoffset`.
 *
 * The arc starts at the 12-o'clock position and sweeps clockwise.
 * Contains no timer logic — feed it a `progress` value from a hook such as
 * `useTimerAnimation`.
 */
export function TimerRing({
  progress,
  color,
  size = 120,
  strokeWidth = 8,
  finished = false,
}: TimerRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Clamp to [0, 1] to guard against out-of-range values.
  const clamped = Math.min(Math.max(progress, 0), 1);
  const offset = circumference * (1 - clamped);

  const center = size / 2;

  const ringClass = finished
    ? `${styles.ring} ${styles.ringFinished}`
    : styles.ring;

  const progressClass = finished
    ? `${styles.progress} ${styles.progressFinished}`
    : styles.progress;

  return (
    <svg
      className={ringClass}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      style={finished ? { color } : undefined}
    >
      {/* Background track */}
      <circle
        className={styles.track}
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        strokeWidth={strokeWidth}
      />

      {/* Foreground progress arc */}
      <circle
        className={progressClass}
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${center} ${center})`}
      />
    </svg>
  );
}
