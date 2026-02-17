/**
 * Convert a duration in seconds to a `mm:ss` display string.
 *
 * @param seconds - Non-negative integer of total seconds.
 * @returns Formatted string, e.g. `"03:05"`.
 */
export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
