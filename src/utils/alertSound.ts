/**
 * Audio alert utility using the Web Audio API.
 *
 * Generates a short two-tone beep pattern programmatically — no external
 * audio files required. The pattern plays three ascending tones to attract
 * attention without being jarring.
 *
 * Web Audio API playback is allowed after the first user interaction
 * (e.g. tapping "Start"), which satisfies browser autoplay policies.
 */

let audioCtx: AudioContext | null = null;

/**
 * Lazily initialise a shared `AudioContext`.
 *
 * Reuses a single context across all calls to avoid hitting browser limits
 * on the number of active contexts. Returns `null` when the Web Audio API
 * is unavailable (e.g. in SSR or unsupported browsers).
 */
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') {
    return null;
  }
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

/**
 * Resume a suspended AudioContext (required after first user interaction).
 *
 * Browsers suspend AudioContexts created before a user gesture. Call this
 * to ensure the context is in `'running'` state before scheduling audio.
 */
async function ensureResumed(ctx: AudioContext): Promise<void> {
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
}

/**
 * Play a short alert sound to signal that a timer has finished.
 *
 * Generates a three-tone ascending beep pattern:
 *   - 660 Hz for 120 ms
 *   - 880 Hz for 120 ms
 *   - 1100 Hz for 180 ms
 *
 * Each tone uses a sine wave with a quick exponential ramp-down to prevent
 * audible clicks. The total duration is ~500 ms.
 *
 * Safe to call multiple times — overlapping calls produce overlapping tones
 * which naturally reinforces the alert.
 *
 * No-op when the Web Audio API is unavailable.
 */
export async function playAlertSound(): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;

  await ensureResumed(ctx);

  const now = ctx.currentTime;

  const tones: Array<{ freq: number; start: number; duration: number }> = [
    { freq: 660, start: now, duration: 0.12 },
    { freq: 880, start: now + 0.15, duration: 0.12 },
    { freq: 1100, start: now + 0.30, duration: 0.18 },
  ];

  for (const tone of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = tone.freq;

    // Start at moderate volume, ramp down to avoid clicks
    gain.gain.setValueAtTime(0.3, tone.start);
    gain.gain.exponentialRampToValueAtTime(0.001, tone.start + tone.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(tone.start);
    osc.stop(tone.start + tone.duration + 0.01);
  }
}

/**
 * Reset the shared AudioContext — **test-only**.
 *
 * Gated behind `import.meta.env.MODE` so it is stripped from production
 * builds by Vite's dead-code elimination (no reliance on tree-shaking alone).
 *
 * @internal
 */
export function __resetAudioForTesting(): void {
  if (import.meta.env?.MODE !== 'test') return;
  if (audioCtx) {
    try { audioCtx.close(); } catch { /* ignore */ }
    audioCtx = null;
  }
}
