import { t } from '../i18n';

export type TimeInputMode = 'timestamp' | 'date';

export interface TimeFormatResult {
  iso: string;
  seconds: string;
  milliseconds: string;
  local: string;
  localZone: string;
  offset: string;
  rfc2822: string;
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

export function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || t('Local time zone', '本地时区');
  } catch {
    return t('Local time zone', '本地时区');
  }
}

export function formatLocal(date: Date): string {
  const fraction = date.getMilliseconds() ? `.${pad(date.getMilliseconds(), 3)}` : '';
  return [
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${fraction}`,
  ].join(' ');
}

export function formatUtcOffset(date: Date): string {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const absolute = Math.abs(minutes);
  return `UTC${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

function ensureRange(date: Date): Date {
  const year = date.getUTCFullYear();
  if (year < 1 || year > 9999) {
    throw new Error(t('Time is outside the supported range.', '时间超出支持范围。'));
  }
  return date;
}

export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds';

export function detectTimestampUnit(value: string) {
  return !value.includes('.') && Math.abs(Number(value)) >= 1e11 ? 'milliseconds' : 'seconds';
}

export function parseTimestamp(input: string, unit: TimestampUnit = 'auto'): Date {
  const value = input.trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(value)) {
    throw new Error(
      t('Enter a Unix timestamp in seconds or milliseconds.', '请输入 Unix 时间戳，支持秒或毫秒。'),
    );
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) throw new Error(t('Invalid timestamp value.', '时间戳数值无效。'));

  const resolved = unit === 'auto' ? detectTimestampUnit(value) : unit;
  if (resolved === 'milliseconds' && !Number.isInteger(numeric)) {
    throw new Error(t('Use whole milliseconds.', '毫秒请输入整数。'));
  }
  const milliseconds = resolved === 'milliseconds' ? numeric : Math.round(numeric * 1000);

  if (!Number.isSafeInteger(milliseconds)) {
    throw new Error(t('Timestamp is outside the supported range.', '时间戳超出支持范围。'));
  }
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) {
    throw new Error(t('Timestamp is outside the supported range.', '时间戳超出支持范围。'));
  }
  return ensureRange(date);
}

// Validate calendar components before applying a timezone. Date parsing alone
// normalizes dates such as February 29 in a non-leap year into the next month.
function checkCalendarDate(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(t('That date or time does not exist.', '日期或时间不存在。'));
  }
}

export function parseDateText(input: string): Date {
  const value = input.trim();
  if (!value) throw new Error(t('Enter a date and time.', '请输入日期时间。'));

  // ISO 8601 with an explicit timezone.
  if (
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
  ) {
    checkCalendarDate(
      Number(value.slice(0, 4)),
      Number(value.slice(5, 7)),
      Number(value.slice(8, 10)),
    );
    const date = new Date(value.replace(' ', 'T'));
    if (Number.isNaN(date.getTime()))
      throw new Error(t('Invalid date and time.', '日期时间无效。'));
    return ensureRange(date);
  }

  // RFC 2822, e.g. "Sun, 29 Nov 2026 08:00:00 GMT".
  const rfc =
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+\d{2}:\d{2}(?::\d{2})?\s+(?:GMT|UTC|[+-](?:[01]\d|2[0-3])[0-5]\d)$/i.exec(
      value,
    );
  if (rfc) {
    const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    checkCalendarDate(Number(rfc[3]), months.indexOf(rfc[2].toLowerCase()) + 1, Number(rfc[1]));
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
      throw new Error(t('Invalid date and time.', '日期时间无效。'));
    return ensureRange(date);
  }

  // Local date/time without a timezone: YYYY-MM-DD, YYYY/MM/DD, 中文日期，
  // optionally followed by HH:mm[:ss[.SSS]].
  const normalized = value
    .replace(/[年月]/g, '-')
    .replace(/日/g, ' ')
    .replace(/\//g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  const match =
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(
      normalized,
    );

  if (!match) {
    throw new Error(
      t(
        'Unrecognized date format. Use ISO 8601, YYYY-MM-DD HH:mm:ss or RFC 2822.',
        '无法识别日期格式。支持 ISO 8601、YYYY-MM-DD HH:mm:ss 或 RFC 2822。',
      ),
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4] ?? 0);
  const minute = Number(match[5] ?? 0);
  const second = Number(match[6] ?? 0);
  const millisecond = Number((match[7] ?? '0').padEnd(3, '0'));

  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(hour, minute, second, millisecond);

  const valid =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === hour &&
    date.getMinutes() === minute &&
    date.getSeconds() === second &&
    date.getMilliseconds() === millisecond;

  if (!valid) throw new Error(t('That date or time does not exist.', '日期或时间不存在。'));
  return ensureRange(date);
}

export function parseTimeInput(
  input: string,
  mode: TimeInputMode,
  unit: TimestampUnit = 'auto',
): Date {
  return mode === 'timestamp' ? parseTimestamp(input, unit) : parseDateText(input);
}

export function formatDateTime(date: Date): TimeFormatResult {
  return {
    iso: date.toISOString(),
    seconds: String(Math.floor(date.getTime() / 1000)),
    milliseconds: String(date.getTime()),
    local: formatLocal(date),
    localZone: getLocalTimeZone(),
    offset: formatUtcOffset(date),
    rfc2822: date.toUTCString(),
  };
}

export function formatInputForMode(date: Date, mode: TimeInputMode): string {
  if (mode === 'date') {
    // Prefer local time, but preserve the exact instant through a repeated DST hour.
    const local = formatLocal(date);
    if (date.getFullYear() < 1 || date.getFullYear() > 9999) return date.toISOString();
    return parseDateText(local).getTime() === date.getTime() ? local : date.toISOString();
  }
  const ms = date.getTime();
  const seconds = ms / 1000;
  // The input parser treats absolute integers below 1e11 as seconds.
  if (ms % 1000 === 0 && Math.abs(seconds) < 1e11) return String(seconds);
  return Math.abs(ms) >= 1e11 ? String(ms) : String(seconds);
}
