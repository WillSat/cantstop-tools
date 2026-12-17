// Calendar days are UTC day numbers so a daylight-saving change never shortens a day.
const DAY = 86400000;
export const dayNumber = (value: string) =>
  /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000')
    ? Date.parse(value + 'T00:00Z') / DAY
    : NaN;
export function dayString(day: number) {
  if (!Number.isInteger(day) || day < dayNumber('0001-01-01') || day > dayNumber('9999-12-31'))
    return '';
  return new Date(day * DAY).toISOString().slice(0, 10);
}
export function today() {
  const now = new Date();
  return dayString(Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / DAY));
}
function weekday(day: number) {
  const n = new Date(day * DAY).getUTCDay();
  return n > 0 && n < 6;
}
// Count (earlier, later], optionally including the earlier date too.
export function interval(a: number, b: number, inclusive: boolean) {
  const days = Math.abs(b - a) + Number(inclusive);
  let work = Math.floor(days / 7) * 5;
  for (let i = 0; i < days % 7; i++) if (weekday(Math.max(a, b) - i)) work++;
  return { days, work, weekend: days - work };
}
export type DateUnit = 'days' | 'weeks' | 'months' | 'years' | 'workdays';
export function shiftDay(day: number, amount: number, unit: DateUnit) {
  if (!Number.isInteger(day) || !Number.isInteger(amount) || Math.abs(amount) > 4000000) return NaN;
  if (unit === 'days' || unit === 'weeks') return day + amount * (unit === 'weeks' ? 7 : 1);
  if (unit === 'workdays') {
    if (!amount) return day;
    const step = Math.sign(amount);
    let left = Math.abs(amount);
    // Leave at least one step so a weekend start lands on a weekday.
    const weeks = Math.floor((left - 1) / 5);
    day += weeks * 7 * step;
    left -= weeks * 5;
    while (left > 0) {
      day += step;
      if (weekday(day)) left--;
    }
    return day;
  }
  const d = new Date(day * DAY);
  const original = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + amount * (unit === 'years' ? 12 : 1) + 1, 0);
  d.setUTCDate(Math.min(original, d.getUTCDate()));
  return d.getTime() / DAY;
}
