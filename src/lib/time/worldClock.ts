const formatters = new Map<string, Intl.DateTimeFormat>();
export function wallTime(instant: number, zone: string) {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(zone, formatter);
  }
  const { year, month, day, hour, minute, second } = Object.fromEntries(
    formatter.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return year.padStart(4, '0') + '-' + month + '-' + day + 'T' + hour + ':' + minute + ':' + second;
}

// Sample both sides of a possible clock change and verify each candidate.
// A skipped wall time has no match. A repeated one has two.
export function meetingInstants(value: string, zone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) || value < '1900-01-01T00:00') return [];
  const guess = Date.parse(value + 'Z');
  if (!Number.isFinite(guess)) return [];
  const matches = new Set<number>();
  for (const delta of [-86400000, 0, 86400000]) {
    const sample = guess + delta;
    const offset = Date.parse(wallTime(sample, zone) + 'Z') - sample;
    const candidate = guess - offset;
    if (Number.isFinite(candidate) && wallTime(candidate, zone).slice(0, 16) === value)
      matches.add(candidate);
  }
  return [...matches].sort((a, b) => a - b);
}
