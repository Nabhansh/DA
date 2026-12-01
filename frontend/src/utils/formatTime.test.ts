import { describe, expect, it } from 'vitest';
import { formatTime, readableStatus } from './formatTime';

describe('time and status presentation', () => {
  it('formats durations with and without hours and clamps negative input', () => {
    expect(formatTime()).toBe('0:00');
    expect(formatTime(-8)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(3661)).toBe('1:01:01');
  });

  it('makes status labels readable and supplies a fallback', () => {
    expect(readableStatus('in_progress')).toBe('in progress');
    expect(readableStatus('')).toBe('unknown');
  });
});
