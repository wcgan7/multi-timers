import type { TimerConfig } from '../types/timer';

/** Default tea-timer presets shipped with the app. */
export const DEFAULT_PRESETS: readonly TimerConfig[] = [
  { id: 'black-tea', label: 'Black Tea', durationSeconds: 180, color: '#1a1a2e' },
  { id: 'green-tea', label: 'Green Tea', durationSeconds: 120, color: '#2d6a4f' },
  { id: 'oolong-tea', label: 'Oolong Tea', durationSeconds: 240, color: '#8B4513' },
  { id: 'jasmine-tea', label: 'Jasmine Tea', durationSeconds: 150, color: '#f4a261' },
  { id: 'earl-grey', label: 'Earl Grey', durationSeconds: 210, color: '#4a4e69' },
  { id: 'matcha', label: 'Matcha', durationSeconds: 90, color: '#588157' },
] as const;
