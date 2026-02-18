import { describe, it, expect } from 'vitest';
import { formatTime } from './formatTime';

describe('formatTime', () => {
  it('formats 0 seconds as 00:00', () => {
    expect(formatTime(0)).toBe('00:00');
  });

  it('formats single-digit seconds with leading zero', () => {
    expect(formatTime(5)).toBe('00:05');
  });

  it('formats 59 seconds as 00:59', () => {
    expect(formatTime(59)).toBe('00:59');
  });

  it('formats 60 seconds as 01:00', () => {
    expect(formatTime(60)).toBe('01:00');
  });

  it('formats 61 seconds as 01:01', () => {
    expect(formatTime(61)).toBe('01:01');
  });

  it('formats 90 seconds as 01:30', () => {
    expect(formatTime(90)).toBe('01:30');
  });

  it('formats values over 10 minutes correctly', () => {
    expect(formatTime(600)).toBe('10:00');
  });

  it('formats large values (e.g. 3661 seconds = 61:01)', () => {
    expect(formatTime(3661)).toBe('61:01');
  });

  it('formats 3599 seconds as 59:59', () => {
    expect(formatTime(3599)).toBe('59:59');
  });

  it('formats 3600 seconds as 60:00', () => {
    expect(formatTime(3600)).toBe('60:00');
  });

  it('pads both minutes and seconds to two digits', () => {
    expect(formatTime(65)).toBe('01:05');
  });

  it('handles typical tea timer durations', () => {
    expect(formatTime(180)).toBe('03:00'); // 3 minutes
    expect(formatTime(300)).toBe('05:00'); // 5 minutes
    expect(formatTime(420)).toBe('07:00'); // 7 minutes
  });

  it('handles negative input gracefully', () => {
    // formatTime uses Math.floor and modulo — negative values produce
    // negative components. This documents current behavior so callers
    // know to clamp before calling.
    expect(formatTime(-1)).toBe('-1:-1');
    expect(formatTime(-61)).toBe('-2:-1');
  });
});
