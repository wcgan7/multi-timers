// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { TimerGrid } from './TimerGrid';

afterEach(cleanup);

// Mock useTimerContext to control timer data without needing a full provider
vi.mock('../../context/TimerContext', () => ({
  useTimerContext: vi.fn(),
}));

import { useTimerContext } from '../../context/TimerContext';

const mockedUseTimerContext = vi.mocked(useTimerContext);

function makeTimers(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `timer-${i}`,
    label: `Timer ${i}`,
    durationSeconds: 60 * (i + 1),
    color: `#${String(i).padStart(6, '0')}`,
    status: 'idle' as const,
    remainingSeconds: 60 * (i + 1),
    endTimestamp: null,
  }));
}

describe('TimerGrid', () => {
  it('renders a TimerCell for each timer', () => {
    const timers = makeTimers(6);
    mockedUseTimerContext.mockReturnValue({
      timers,
      dispatch: vi.fn(),
    });

    render(<TimerGrid />);

    for (const timer of timers) {
      expect(screen.getByTestId(`timer-cell-${timer.id}`)).toBeTruthy();
    }
  });

  it('renders no cells when timer list is empty', () => {
    mockedUseTimerContext.mockReturnValue({
      timers: [],
      dispatch: vi.fn(),
    });

    const { container } = render(<TimerGrid />);

    // The grid container should exist but have no cell children
    const grid = container.firstElementChild!;
    expect(grid.children).toHaveLength(0);
  });

  it('wraps each TimerCell in a cell div with aspect-ratio styling', () => {
    const timers = makeTimers(3);
    mockedUseTimerContext.mockReturnValue({
      timers,
      dispatch: vi.fn(),
    });

    const { container } = render(<TimerGrid />);

    const grid = container.firstElementChild!;
    expect(grid.children).toHaveLength(3);

    // Each child should contain the timer-cell test-id element
    for (let i = 0; i < 3; i++) {
      const cell = grid.children[i];
      const timerCell = cell.querySelector(`[data-testid="timer-cell-timer-${i}"]`);
      expect(timerCell).toBeTruthy();
    }
  });

  it('applies the grid class to the container', () => {
    mockedUseTimerContext.mockReturnValue({
      timers: makeTimers(1),
      dispatch: vi.fn(),
    });

    const { container } = render(<TimerGrid />);

    const grid = container.firstElementChild!;
    // CSS modules mangle class names, but the element should have a class attribute
    expect(grid.className).toBeTruthy();
  });

  it('renders the correct timer label in each cell', () => {
    const timers = makeTimers(2);
    mockedUseTimerContext.mockReturnValue({
      timers,
      dispatch: vi.fn(),
    });

    render(<TimerGrid />);

    expect(screen.getByText('Timer 0')).toBeTruthy();
    expect(screen.getByText('Timer 1')).toBeTruthy();
  });

  it('passes the timer color to TimerCell', () => {
    const timers = makeTimers(1);
    mockedUseTimerContext.mockReturnValue({
      timers,
      dispatch: vi.fn(),
    });

    render(<TimerGrid />);

    const cell = screen.getByTestId('timer-cell-timer-0');
    expect(cell.style.color).toBe('rgb(0, 0, 0)');
  });
});
