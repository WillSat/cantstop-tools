import { describe, expect, it } from 'vitest';
import { formatInputForMode, parseDateText, parseTimestamp } from './timestamp';

describe('timestamp conversions', () => {
  it('lets users override the unit for timestamps near the epoch', () => {
    expect(parseTimestamp('123').getTime()).toBe(123000);
    expect(parseTimestamp('123', 'milliseconds').getTime()).toBe(123);
    expect(parseTimestamp('-0.5', 'seconds').getTime()).toBe(-500);
    expect(parseTimestamp('100000000000', 'seconds').getTime()).toBe(100000000000000);
    expect(() => parseTimestamp('1.5', 'milliseconds')).toThrow();
  });
  it.each([
    1700000000123, 1700000000000, -123, 0, 1, 100000000000000, -62135596800000, 253402300799999,
  ])('preserves the instant %d across mode changes', (ms) => {
    const text = formatInputForMode(new Date(ms), 'date');
    const stamp = formatInputForMode(parseDateText(text), 'timestamp');
    expect(parseTimestamp(stamp).getTime()).toBe(ms);
  });

  it.each([
    '2025-02-29T12:00:00Z',
    '2026-04-31 23:00+0800',
    'Thu, 29 Feb 2025 12:00:00 GMT',
    '2026-02-30',
  ])('rejects invalid calendar date %s', (input) => {
    expect(() => parseDateText(input)).toThrow();
  });

  it('validates the calendar day before applying a timezone offset', () => {
    expect(parseDateText('2024-02-29T23:59:59.123-04:00').toISOString()).toBe(
      '2024-03-01T03:59:59.123Z',
    );
  });
});
