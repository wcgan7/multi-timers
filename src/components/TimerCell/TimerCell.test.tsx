// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { TimerCell } from './TimerCell';
import type { TimerState } from '../../types/timer';

afterEach(cleanup);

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

describe('TimerCell', () => {
  it('renders a data-testid attribute using the timer id', () => {
    render(<TimerCell timer={makeTimer({ id: 'my-timer' })} />);

    expect(screen.getByTestId('timer-cell-my-timer')).toBeTruthy();
  });

  it('displays the timer label', () => {
    render(<TimerCell timer={makeTimer({ label: 'Earl Grey' })} />);

    expect(screen.getByText('Earl Grey')).toBeTruthy();
  });

  it('applies the timer color as inline style', () => {
    render(<TimerCell timer={makeTimer({ color: '#00ff00' })} />);

    const cell = screen.getByTestId('timer-cell-test');
    expect(cell.style.color).toBe('rgb(0, 255, 0)');
  });

  it('renders different timers with distinct ids', () => {
    const { rerender } = render(
      <TimerCell timer={makeTimer({ id: 'alpha', label: 'Alpha' })} />,
    );
    expect(screen.getByTestId('timer-cell-alpha')).toBeTruthy();
    expect(screen.getByText('Alpha')).toBeTruthy();

    rerender(
      <TimerCell timer={makeTimer({ id: 'beta', label: 'Beta' })} />,
    );
    expect(screen.getByTestId('timer-cell-beta')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
  });
});
