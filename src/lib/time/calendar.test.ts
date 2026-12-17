import { describe, it, expect } from 'vitest';
import { dayString, dayNumber, shiftDay, interval } from './calendar';
import { meetingInstants, wallTime } from './worldClock';

describe('calendar arithmetic', () => {
  const fri = dayNumber('2024-03-08'),
    mon = dayNumber('2024-03-11');
  it('counts weekdays and both endpoints independently of time changes', () => {
    expect(interval(fri, mon, false)).toEqual({ days: 3, work: 1, weekend: 2 });
    expect(interval(mon, fri, true)).toEqual({ days: 4, work: 2, weekend: 2 });
    expect(interval(fri, fri, false).days).toBe(0);
    expect(interval(fri, fri, true).work).toBe(1);
  });
  it('clamps dates and shifts workdays in both directions', () => {
    expect(dayString(shiftDay(dayNumber('2024-01-31'), 1, 'months'))).toBe('2024-02-29');
    expect(dayString(shiftDay(dayNumber('2024-02-29'), 1, 'years'))).toBe('2025-02-28');
    expect(shiftDay(fri, 1, 'workdays')).toBe(mon);
    expect(shiftDay(mon, -1, 'workdays')).toBe(fri);
    expect(shiftDay(fri + 1, 6, 'workdays')).toBe(mon + 7);
    expect(shiftDay(fri + 2, -6, 'workdays')).toBe(fri - 7);
  });
});
describe('meeting time', () => {
  it('distinguishes a skipped hour and both occurrences of a repeated hour', () => {
    const zone = 'America/New_York';
    expect(meetingInstants('2024-03-10T02:30', zone)).toEqual([]);
    expect(meetingInstants('2024-11-03T01:30', zone)).toEqual([
      Date.parse('2024-11-03T05:30Z'),
      Date.parse('2024-11-03T06:30Z'),
    ]);
  });
  it('preserves fractional-hour offsets and rolls over midnight', () => {
    const [instant] = meetingInstants('2026-01-01T00:00', 'Asia/Kathmandu');
    expect(wallTime(instant, 'UTC')).toBe('2025-12-31T18:15:00');
  });
});
