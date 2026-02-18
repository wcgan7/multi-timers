// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { TimerCell } from './TimerCell';
import { TimerProvider, useTimerContext } from '../../context/TimerContext';
import { __resetForTesting } from '../../hooks/useTimer';
import type { TimerState } from '../../types/timer';

function makeTimer(overrides: Partial<TimerState> = {}): TimerState {
  return {
    id: 'test',
    label: 'Test Timer',
    durationSeconds: 120,
    color: '#ff0000',
    status: 'idle',
    remainingSeconds: 120,
    endTimestamp: null,
    ...overrides,
  };
}

/**
 * Render TimerCell within a TimerProvider that has a specific timer
 * seeded via localStorage.
 */
function renderWithTimer(timer: TimerState) {
  localStorage.setItem('milk-tea-timers', JSON.stringify([timer]));
  return render(
    <TimerProvider>
      <TimerCell timer={timer} />
    </TimerProvider>,
  );
}

/** Helper component to read live timer state from context. */
function TimerStateReader({ id }: { id: string }) {
  const { timers } = useTimerContext();
  const timer = timers.find((t) => t.id === id);
  if (!timer) return null;
  return (
    <div data-testid="state-reader" data-status={timer.status}>
      {timer.remainingSeconds}
    </div>
  );
}

/**
 * Render TimerCell alongside a state reader to assert on context changes
 * caused by interactions.
 */
function renderWithStateReader(timer: TimerState) {
  localStorage.setItem('milk-tea-timers', JSON.stringify([timer]));
  return render(
    <TimerProvider>
      <TimerCell timer={timer} />
      <TimerStateReader id={timer.id} />
    </TimerProvider>,
  );
}

afterEach(cleanup);

describe('TimerCell — rendering', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Worker not available in test');
        }
      },
    );
    __resetForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders a data-testid attribute using the timer id', () => {
    renderWithTimer(makeTimer({ id: 'my-timer' }));

    expect(screen.getByTestId('timer-cell-my-timer')).toBeTruthy();
  });

  it('displays the timer label', () => {
    renderWithTimer(makeTimer({ label: 'Earl Grey' }));

    expect(screen.getByText('Earl Grey')).toBeTruthy();
  });

  it('applies the timer color as inline style', () => {
    renderWithTimer(makeTimer({ color: '#00ff00' }));

    const cell = screen.getByTestId('timer-cell-test');
    expect(cell.style.color).toBe('rgb(0, 255, 0)');
  });

  it('displays formatted remaining time', () => {
    renderWithTimer(makeTimer({ remainingSeconds: 65 }));

    expect(screen.getByTestId('timer-time-test').textContent).toBe('01:05');
  });

  it('renders with different timer statuses without error', () => {
    const statuses: TimerState['status'][] = ['idle', 'running', 'paused', 'finished'];

    for (const status of statuses) {
      const timer = makeTimer({ id: `status-${status}`, status });
      localStorage.setItem('milk-tea-timers', JSON.stringify([timer]));
      const { unmount } = render(
        <TimerProvider>
          <TimerCell timer={timer} />
        </TimerProvider>,
      );
      expect(screen.getByTestId(`timer-cell-status-${status}`)).toBeTruthy();
      unmount();
      __resetForTesting();
    }
  });

  it('renders as a div element', () => {
    renderWithTimer(makeTimer());

    const cell = screen.getByTestId('timer-cell-test');
    expect(cell.tagName).toBe('DIV');
  });
});

describe('TimerCell — interactions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    localStorage.clear();
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Worker not available in test');
        }
      },
    );
    __resetForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('click starts an idle timer', () => {
    const timer = makeTimer({ id: 'click-test', status: 'idle', remainingSeconds: 120 });
    renderWithStateReader(timer);

    const reader = screen.getByTestId('state-reader');
    expect(reader.getAttribute('data-status')).toBe('idle');

    fireEvent.click(screen.getByTestId('timer-cell-click-test'));

    expect(reader.getAttribute('data-status')).toBe('running');
  });

  it('second click pauses a running timer', () => {
    const timer = makeTimer({ id: 'click-test', status: 'idle', remainingSeconds: 120 });
    renderWithStateReader(timer);

    const cell = screen.getByTestId('timer-cell-click-test');
    const reader = screen.getByTestId('state-reader');

    // First click → start
    fireEvent.click(cell);
    expect(reader.getAttribute('data-status')).toBe('running');

    // Second click → pause
    fireEvent.click(cell);
    expect(reader.getAttribute('data-status')).toBe('paused');
  });

  it('double-click resets the timer', () => {
    const timer = makeTimer({
      id: 'dbl-test',
      status: 'running',
      remainingSeconds: 50,
      durationSeconds: 120,
      endTimestamp: 1_000_000 + 50_000,
    });
    renderWithStateReader(timer);

    const reader = screen.getByTestId('state-reader');
    expect(reader.getAttribute('data-status')).toBe('running');

    fireEvent.doubleClick(screen.getByTestId('timer-cell-dbl-test'));

    expect(reader.getAttribute('data-status')).toBe('idle');
    // Remaining seconds should be reset to full duration
    expect(reader.textContent).toBe('120');
  });

  it('double-click resets a paused timer to full duration', () => {
    const timer = makeTimer({
      id: 'dbl-paused',
      status: 'paused',
      remainingSeconds: 30,
      durationSeconds: 120,
    });
    renderWithStateReader(timer);

    const reader = screen.getByTestId('state-reader');
    expect(reader.getAttribute('data-status')).toBe('paused');

    fireEvent.doubleClick(screen.getByTestId('timer-cell-dbl-paused'));

    expect(reader.getAttribute('data-status')).toBe('idle');
    expect(reader.textContent).toBe('120');
  });

  it('double-click resets a finished timer', () => {
    const timer = makeTimer({
      id: 'dbl-finished',
      status: 'finished',
      remainingSeconds: 0,
      durationSeconds: 120,
    });
    renderWithStateReader(timer);

    const reader = screen.getByTestId('state-reader');
    expect(reader.getAttribute('data-status')).toBe('finished');

    fireEvent.doubleClick(screen.getByTestId('timer-cell-dbl-finished'));

    expect(reader.getAttribute('data-status')).toBe('idle');
    expect(reader.textContent).toBe('120');
  });
});
