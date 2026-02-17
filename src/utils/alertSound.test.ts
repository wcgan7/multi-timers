// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { playAlertSound, __resetAudioForTesting } from './alertSound';

/** Minimal mock for OscillatorNode. */
function makeOscillator() {
  return {
    type: 'sine' as OscillatorType,
    frequency: { value: 0 },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
}

/** Minimal mock for GainNode. */
function makeGain() {
  return {
    gain: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  };
}

describe('playAlertSound', () => {
  let mockCtx: {
    currentTime: number;
    state: AudioContextState;
    resume: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    createOscillator: ReturnType<typeof vi.fn>;
    createGain: ReturnType<typeof vi.fn>;
    destination: object;
  };

  beforeEach(() => {
    __resetAudioForTesting();

    mockCtx = {
      currentTime: 0,
      state: 'running' as AudioContextState,
      resume: vi.fn(async () => {}),
      close: vi.fn(),
      createOscillator: vi.fn(makeOscillator),
      createGain: vi.fn(makeGain),
      destination: {},
    };

    // Stub global AudioContext
    vi.stubGlobal('AudioContext', vi.fn(() => mockCtx));
  });

  afterEach(() => {
    __resetAudioForTesting();
    vi.unstubAllGlobals();
  });

  it('creates an AudioContext and three oscillator/gain pairs', async () => {
    await playAlertSound();

    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(3);
    expect(mockCtx.createGain).toHaveBeenCalledTimes(3);
  });

  it('sets three ascending frequencies', async () => {
    const oscillators: Array<ReturnType<typeof makeOscillator>> = [];
    mockCtx.createOscillator.mockImplementation(() => {
      const osc = makeOscillator();
      oscillators.push(osc);
      return osc;
    });

    await playAlertSound();

    expect(oscillators[0].frequency.value).toBe(660);
    expect(oscillators[1].frequency.value).toBe(880);
    expect(oscillators[2].frequency.value).toBe(1100);
  });

  it('connects oscillators → gain → destination', async () => {
    const gains: Array<ReturnType<typeof makeGain>> = [];
    mockCtx.createGain.mockImplementation(() => {
      const g = makeGain();
      gains.push(g);
      return g;
    });

    await playAlertSound();

    for (const g of gains) {
      expect(g.connect).toHaveBeenCalledWith(mockCtx.destination);
    }
  });

  it('resumes a suspended AudioContext', async () => {
    mockCtx.state = 'suspended';

    await playAlertSound();

    expect(mockCtx.resume).toHaveBeenCalled();
  });

  it('does not resume an already running AudioContext', async () => {
    mockCtx.state = 'running';

    await playAlertSound();

    expect(mockCtx.resume).not.toHaveBeenCalled();
  });

  it('reuses the same AudioContext across calls', async () => {
    await playAlertSound();
    await playAlertSound();

    // AudioContext constructor should only be called once
    expect(AudioContext).toHaveBeenCalledTimes(1);
  });

  it('is a no-op when AudioContext is unavailable', async () => {
    vi.stubGlobal('AudioContext', undefined);

    // Should not throw
    await playAlertSound();
  });
});
