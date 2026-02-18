// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Unit tests for the timer Web Worker module.
 *
 * The worker runs inside a `self` scope, so we simulate it by importing
 * the module in an environment where `self.postMessage` and
 * `self.onmessage` are available (jsdom provides the global `self`).
 */

describe('timer.worker', () => {
  let postMessageSpy: ReturnType<typeof vi.fn>;
  let originalOnMessage: typeof self.onmessage;

  beforeEach(() => {
    vi.useFakeTimers();
    postMessageSpy = vi.fn();
    self.postMessage = postMessageSpy;
    originalOnMessage = self.onmessage;
  });

  afterEach(() => {
    // Send stop to clean up any running interval
    if (self.onmessage) {
      self.onmessage(
        new MessageEvent('message', { data: { command: 'stop' } }),
      );
    }
    vi.useRealTimers();
    vi.resetModules();
    self.onmessage = originalOnMessage;
  });

  async function loadWorker() {
    // Dynamic import with resetModules ensures fresh module state each test
    await import('../workers/timer.worker.ts');
  }

  it('registers an onmessage handler on self', async () => {
    await loadWorker();
    expect(self.onmessage).toBeTypeOf('function');
  });

  it('does not tick before receiving a start command', async () => {
    await loadWorker();
    vi.advanceTimersByTime(1000);
    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it('starts ticking at 250ms intervals after start command', async () => {
    await loadWorker();

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );

    vi.advanceTimersByTime(250);
    expect(postMessageSpy).toHaveBeenCalledTimes(1);
    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'tick', now: expect.any(Number) }),
    );

    vi.advanceTimersByTime(250);
    expect(postMessageSpy).toHaveBeenCalledTimes(2);
  });

  it('tick messages contain type and now fields', async () => {
    await loadWorker();

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );
    vi.advanceTimersByTime(250);

    const message = postMessageSpy.mock.calls[0][0];
    expect(message).toEqual({ type: 'tick', now: expect.any(Number) });
    expect(Object.keys(message).sort()).toEqual(['now', 'type']);
  });

  it('stops ticking after stop command', async () => {
    await loadWorker();

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );
    vi.advanceTimersByTime(500);
    expect(postMessageSpy).toHaveBeenCalledTimes(2);

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'stop' } }),
    );
    vi.advanceTimersByTime(500);
    // No additional ticks after stop
    expect(postMessageSpy).toHaveBeenCalledTimes(2);
  });

  it('does not create duplicate intervals on multiple start commands', async () => {
    await loadWorker();

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );
    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );

    vi.advanceTimersByTime(250);
    // Should only fire once per interval, not twice
    expect(postMessageSpy).toHaveBeenCalledTimes(1);
  });

  it('can restart after stop', async () => {
    await loadWorker();

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );
    vi.advanceTimersByTime(250);
    expect(postMessageSpy).toHaveBeenCalledTimes(1);

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'stop' } }),
    );
    vi.advanceTimersByTime(250);
    expect(postMessageSpy).toHaveBeenCalledTimes(1);

    self.onmessage!(
      new MessageEvent('message', { data: { command: 'start' } }),
    );
    vi.advanceTimersByTime(250);
    expect(postMessageSpy).toHaveBeenCalledTimes(2);
  });

  it('stop is a no-op when already stopped', async () => {
    await loadWorker();

    // Should not throw
    self.onmessage!(
      new MessageEvent('message', { data: { command: 'stop' } }),
    );

    vi.advanceTimersByTime(500);
    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it('ignores messages with missing or invalid data', async () => {
    await loadWorker();

    // null data
    self.onmessage!(new MessageEvent('message', { data: null }));
    vi.advanceTimersByTime(250);
    expect(postMessageSpy).not.toHaveBeenCalled();

    // no command field
    self.onmessage!(
      new MessageEvent('message', { data: { foo: 'bar' } }),
    );
    vi.advanceTimersByTime(250);
    expect(postMessageSpy).not.toHaveBeenCalled();

    // unknown command
    self.onmessage!(
      new MessageEvent('message', { data: { command: 'unknown' } }),
    );
    vi.advanceTimersByTime(250);
    expect(postMessageSpy).not.toHaveBeenCalled();
  });
});
