/**
 * Cron expression parsing and next-run calculation.
 *
 * Supports the classic five-field crontab syntax (minute hour day-of-month
 * month day-of-week), numeric ranges, lists, steps, month/weekday names and
 * the common `@hourly`-style macros. Day-of-month and day-of-week follow the
 * Vixie cron rule: when both are restricted, either may match.
 */

export const CRON_FIELD_KEYS = ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'] as const;

export type CronFieldKey = (typeof CRON_FIELD_KEYS)[number];

export interface CronSchedule {
  minutes: number[];
  hours: number[];
  daysOfMonth: number[];
  months: number[];
  daysOfWeek: number[];
  domRestricted: boolean;
  dowRestricted: boolean;
}

export type CronErrorCode =
  | 'field-count'
  | 'field-syntax'
  | 'field-range'
  | 'field-range-order'
  | 'field-step';

export interface CronError {
  code: CronErrorCode;
  field?: CronFieldKey;
  token?: string;
  min?: number;
  max?: number;
}

export type CronParseResult = { ok: true; schedule: CronSchedule } | { ok: false; error: CronError };

interface FieldSpec {
  min: number;
  max: number;
  names?: Record<string, number>;
}

const FIELD_SPECS: Record<CronFieldKey, FieldSpec> = {
  minute: { min: 0, max: 59 },
  hour: { min: 0, max: 23 },
  dayOfMonth: { min: 1, max: 31 },
  month: {
    min: 1,
    max: 12,
    names: {
      JAN: 1,
      FEB: 2,
      MAR: 3,
      APR: 4,
      MAY: 5,
      JUN: 6,
      JUL: 7,
      AUG: 8,
      SEP: 9,
      OCT: 10,
      NOV: 11,
      DEC: 12,
    },
  },
  dayOfWeek: {
    min: 0,
    max: 7,
    names: { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 },
  },
};

const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const MAX_SEARCH_DAYS = 366 * 8 + 8;

function readValue(
  token: string,
  field: CronFieldKey,
): { value: number } | { error: CronError } {
  const spec = FIELD_SPECS[field];
  const upper = token.toUpperCase();
  const numeric = /^\d{1,2}$/.test(token) ? Number(token) : spec.names?.[upper];

  if (numeric === undefined) {
    return { error: { code: 'field-syntax', field, token } };
  }
  if (numeric < spec.min || numeric > spec.max) {
    return { error: { code: 'field-range', field, min: spec.min, max: spec.max } };
  }
  return { value: numeric };
}

function normalizeWeekday(value: number): number {
  return value === 7 ? 0 : value;
}

function parseField(
  raw: string,
  field: CronFieldKey,
): { values: number[] } | { error: CronError } {
  const spec = FIELD_SPECS[field];
  const values = new Set<number>();

  for (const part of raw.split(',')) {
    if (!part) {
      return { error: { code: 'field-syntax', field, token: raw } };
    }

    const slashParts = part.split('/');
    if (slashParts.length > 2) {
      return { error: { code: 'field-syntax', field, token: part } };
    }

    const head = slashParts[0];
    let step = 1;
    if (slashParts.length === 2) {
      const stepText = slashParts[1];
      if (!/^\d+$/.test(stepText) || Number(stepText) === 0) {
        return { error: { code: 'field-step', field, token: stepText } };
      }
      step = Number(stepText);
    }

    let start: number;
    let end: number;

    if (head === '*') {
      start = spec.min;
      end = spec.max;
    } else if (head.includes('-')) {
      const rangeParts = head.split('-');
      if (rangeParts.length !== 2 || !rangeParts[0] || !rangeParts[1]) {
        return { error: { code: 'field-syntax', field, token: head } };
      }
      const from = readValue(rangeParts[0], field);
      if ('error' in from) return from;
      const to = readValue(rangeParts[1], field);
      if ('error' in to) return to;
      if (from.value > to.value) {
        return { error: { code: 'field-range-order', field } };
      }
      start = from.value;
      end = to.value;
    } else {
      const single = readValue(head, field);
      if ('error' in single) return single;
      start = single.value;
      // "5/10" is accepted as "5-max/10", matching common cron implementations.
      end = slashParts.length === 2 ? spec.max : single.value;
    }

    for (let value = start; value <= end; value += step) {
      values.add(field === 'dayOfWeek' ? normalizeWeekday(value) : value);
    }
  }

  return { values: [...values].sort((a, b) => a - b) };
}

export function parseCron(input: string): CronParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: { code: 'field-count' } };
  }

  const source = MACROS[trimmed.toLowerCase()] ?? trimmed;
  const parts = source.split(/\s+/);
  if (parts.length !== 5) {
    return { ok: false, error: { code: 'field-count' } };
  }

  const parsed: Partial<Record<CronFieldKey, number[]>> = {};
  for (let index = 0; index < CRON_FIELD_KEYS.length; index += 1) {
    const field = CRON_FIELD_KEYS[index];
    const result = parseField(parts[index], field);
    if ('error' in result) return { ok: false, error: result.error };
    parsed[field] = result.values;
  }

  return {
    ok: true,
    schedule: {
      minutes: parsed.minute ?? [],
      hours: parsed.hour ?? [],
      daysOfMonth: parsed.dayOfMonth ?? [],
      months: parsed.month ?? [],
      daysOfWeek: parsed.dayOfWeek ?? [],
      domRestricted: parts[2] !== '*',
      dowRestricted: parts[4] !== '*',
    },
  };
}

function dayMatches(schedule: CronSchedule, date: Date): boolean {
  if (!schedule.months.includes(date.getMonth() + 1)) return false;

  const domMatch = schedule.daysOfMonth.includes(date.getDate());
  const dowMatch = schedule.daysOfWeek.includes(date.getDay());

  if (!schedule.domRestricted && !schedule.dowRestricted) return true;
  if (!schedule.domRestricted) return dowMatch;
  if (!schedule.dowRestricted) return domMatch;
  return domMatch || dowMatch;
}

/**
 * Return the next `count` local-time runs at or after the next minute.
 * Searching day by day keeps rare schedules (Feb 29, yearly jobs) cheap.
 */
export function nextCronRuns(schedule: CronSchedule, count: number, from = new Date()): Date[] {
  if (count <= 0 || schedule.minutes.length === 0 || schedule.hours.length === 0) return [];

  const start = new Date(from.getTime());
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 1);

  const results: Date[] = [];
  const firstDay = new Date(start.getTime());
  firstDay.setHours(0, 0, 0, 0);

  for (let offset = 0; offset < MAX_SEARCH_DAYS && results.length < count; offset += 1) {
    const day = new Date(firstDay.getTime());
    day.setDate(firstDay.getDate() + offset);
    if (!dayMatches(schedule, day)) continue;

    for (const hour of schedule.hours) {
      for (const minute of schedule.minutes) {
        const candidate = new Date(day.getTime());
        candidate.setHours(hour, minute, 0, 0);
        if (candidate.getTime() < start.getTime()) continue;
        if (candidate.getDate() !== day.getDate()) continue;
        results.push(candidate);
        if (results.length >= count) return results;
      }
    }
  }

  return results;
}
