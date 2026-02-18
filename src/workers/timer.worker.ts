/**
 * Shared timer Web Worker.
 *
 * Runs a `setInterval` at 250 ms and posts `{ type: 'tick', now }` messages
 * to the main thread while ticking is active.
 *
 * Accepts commands via `postMessage`:
 * - `{ command: 'start' }` — begins ticking.
 * - `{ command: 'stop' }`  — pauses ticking.
 */

import type { WorkerCommand, WorkerTick } from '../types/worker';

const TICK_INTERVAL_MS = 250;

let intervalId: ReturnType<typeof setInterval> | null = null;

function startTicking(): void {
  if (intervalId !== null) return;
  intervalId = setInterval(() => {
    const msg: WorkerTick = { type: 'tick', now: Date.now() };
    self.postMessage(msg);
  }, TICK_INTERVAL_MS);
}

function stopTicking(): void {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

self.onmessage = (e: MessageEvent<WorkerCommand>) => {
  const data = e.data;
  if (data == null || typeof data !== 'object' || !('command' in data)) return;

  switch (data.command) {
    case 'start':
      startTicking();
      break;
    case 'stop':
      stopTicking();
      break;
    default:
      // Unknown command — ignore silently.
      break;
  }
};
