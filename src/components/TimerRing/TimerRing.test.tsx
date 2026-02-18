// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { TimerRing } from './TimerRing';

describe('TimerRing', () => {
  const DEFAULT_SIZE = 120;
  const DEFAULT_STROKE = 8;

  function getCircles(container: HTMLElement) {
    const svg = container.querySelector('svg')!;
    const circles = svg.querySelectorAll('circle');
    return { svg, track: circles[0], progress: circles[1] };
  }

  it('renders an SVG with two circle elements', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="#ff0000" />,
    );
    const { svg, track, progress } = getCircles(container);

    expect(svg).toBeTruthy();
    expect(track).toBeTruthy();
    expect(progress).toBeTruthy();
  });

  it('applies default size and strokeWidth', () => {
    const { container } = render(
      <TimerRing progress={1} color="#00ff00" />,
    );
    const { svg, track, progress } = getCircles(container);

    expect(svg.getAttribute('width')).toBe(String(DEFAULT_SIZE));
    expect(svg.getAttribute('height')).toBe(String(DEFAULT_SIZE));
    expect(track.getAttribute('stroke-width')).toBe(String(DEFAULT_STROKE));
    expect(progress.getAttribute('stroke-width')).toBe(String(DEFAULT_STROKE));
  });

  it('accepts custom size and strokeWidth', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="blue" size={200} strokeWidth={12} />,
    );
    const { svg, progress } = getCircles(container);

    expect(svg.getAttribute('width')).toBe('200');
    expect(svg.getAttribute('height')).toBe('200');
    expect(progress.getAttribute('stroke-width')).toBe('12');
  });

  it('sets the correct stroke color on the progress circle', () => {
    const { container } = render(
      <TimerRing progress={0.75} color="hsl(120,60%,50%)" />,
    );
    const { progress } = getCircles(container);

    expect(progress.getAttribute('stroke')).toBe('hsl(120,60%,50%)');
  });

  it('applies strokeLinecap="round" to the progress circle', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="#000" />,
    );
    const { progress } = getCircles(container);

    expect(progress.getAttribute('stroke-linecap')).toBe('round');
  });

  it('rotates the progress circle -90 degrees for 12-o\'clock start', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="#000" />,
    );
    const { progress } = getCircles(container);
    const center = DEFAULT_SIZE / 2;

    expect(progress.getAttribute('transform')).toBe(
      `rotate(-90 ${center} ${center})`,
    );
  });

  it('computes correct circumference and dashoffset at 0 progress', () => {
    const { container } = render(
      <TimerRing progress={0} color="#000" />,
    );
    const { progress } = getCircles(container);

    const radius = (DEFAULT_SIZE - DEFAULT_STROKE) / 2;
    const circumference = 2 * Math.PI * radius;

    expect(progress.getAttribute('stroke-dasharray')).toBe(
      String(circumference),
    );
    // At 0 progress the full circumference is hidden
    expect(Number(progress.getAttribute('stroke-dashoffset'))).toBeCloseTo(
      circumference,
    );
  });

  it('computes correct dashoffset at full progress', () => {
    const { container } = render(
      <TimerRing progress={1} color="#000" />,
    );
    const { progress } = getCircles(container);

    // At full progress the offset should be 0
    expect(Number(progress.getAttribute('stroke-dashoffset'))).toBeCloseTo(0);
  });

  it('computes correct dashoffset at 50% progress', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="#000" />,
    );
    const { progress } = getCircles(container);

    const radius = (DEFAULT_SIZE - DEFAULT_STROKE) / 2;
    const circumference = 2 * Math.PI * radius;

    expect(Number(progress.getAttribute('stroke-dashoffset'))).toBeCloseTo(
      circumference * 0.5,
    );
  });

  it('clamps progress values above 1', () => {
    const { container } = render(
      <TimerRing progress={1.5} color="#000" />,
    );
    const { progress } = getCircles(container);

    // Clamped to 1 → offset should be 0
    expect(Number(progress.getAttribute('stroke-dashoffset'))).toBeCloseTo(0);
  });

  it('clamps negative progress values to 0', () => {
    const { container } = render(
      <TimerRing progress={-0.3} color="#000" />,
    );
    const { progress } = getCircles(container);

    const radius = (DEFAULT_SIZE - DEFAULT_STROKE) / 2;
    const circumference = 2 * Math.PI * radius;

    // Clamped to 0 → full offset
    expect(Number(progress.getAttribute('stroke-dashoffset'))).toBeCloseTo(
      circumference,
    );
  });

  it('marks the SVG as aria-hidden', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="#000" />,
    );
    const { svg } = getCircles(container);

    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });

  it('uses fill="none" on both circles', () => {
    const { container } = render(
      <TimerRing progress={0.5} color="#000" />,
    );
    const { track, progress } = getCircles(container);

    expect(track.getAttribute('fill')).toBe('none');
    expect(progress.getAttribute('fill')).toBe('none');
  });

  it('does not apply finished CSS classes by default', () => {
    const { container } = render(
      <TimerRing progress={0} color="#000" />,
    );
    const { svg, progress } = getCircles(container);

    expect(svg.className.baseVal).not.toContain('ringFinished');
    expect(progress.getAttribute('class')).not.toContain('progressFinished');
  });

  it('applies finished CSS classes when finished=true', () => {
    const { container } = render(
      <TimerRing progress={0} color="#f00" finished />,
    );
    const { svg, progress } = getCircles(container);

    expect(svg.className.baseVal).toContain('ringFinished');
    expect(progress.getAttribute('class')).toContain('progressFinished');
  });

  it('sets inline color style on SVG when finished=true', () => {
    const { container } = render(
      <TimerRing progress={0} color="#ff0000" finished />,
    );
    const { svg } = getCircles(container);

    expect(svg.style.color).toBeTruthy();
  });

  it('does not set inline color style when finished=false', () => {
    const { container } = render(
      <TimerRing progress={0} color="#ff0000" />,
    );
    const { svg } = getCircles(container);

    expect(svg.style.color).toBe('');
  });
});
