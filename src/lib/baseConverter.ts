/**
 * Exact integer conversion between binary, octal, decimal, hexadecimal and
 * base 24. Everything goes through native BigInt, so no value ever loses
 * precision, no matter how many digits it has.
 */

export const BASES = [2, 8, 10, 16, 24] as const;

export type Base = (typeof BASES)[number];

/** 0-9, then A-N where A = 10 and N = 23. */
export const BASE_24_DIGITS = '0123456789ABCDEFGHIJKLMN';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Longest accepted number, not counting sign or grouping separators. */
export const MAX_DIGITS = 10_000;

export type BaseParseError =
  | { code: 'invalid-char'; char: string; index: number; base: Base }
  | { code: 'sign'; base: Base }
  | { code: 'too-long'; base: Base; max: number };

export type BaseSyncResult =
  | { kind: 'empty' }
  | { kind: 'valid'; value: bigint; values: Record<Base, string> }
  | { kind: 'invalid'; error: BaseParseError };

/** Full-width digits/letters and the Unicode minus are common paste artefacts. */
export function normalizeBaseInput(raw: string): string {
  return raw
    .replace(/[\uFF10-\uFF19]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0xfee0),
    )
    .replace(/[\u2212\uFE63\uFF0D]/g, '-');
}

/**
 * Parses an integer in any supported base. Spaces and underscores are accepted
 * as grouping separators (e.g. `1111 0000` or `DEAD_BEEF`) and are ignored.
 * Full-width digits and letters are normalised first.
 */
export function parseBaseInput(
  raw: string,
  base: Base,
):
  | { kind: 'empty' }
  | { kind: 'valid'; value: bigint }
  | { kind: 'invalid'; error: BaseParseError } {
  const normalized = normalizeBaseInput(raw).trim();
  if (normalized.length === 0) return { kind: 'empty' };

  let sign = 1n;
  let start = 0;
  if (normalized[0] === '-' || normalized[0] === '+') {
    if (normalized[0] === '-') sign = -1n;
    start = 1;
  }
  if (start === normalized.length) {
    return { kind: 'invalid', error: { code: 'sign', base } };
  }

  let digitCount = 0;
  let value = 0n;
  const radix = BigInt(base);

  for (let index = start; index < normalized.length; index += 1) {
    const char = normalized[index];
    if (char === ' ' || char === '_' || char === '\t') continue;

    const digit = DIGITS.indexOf(char.toUpperCase());
    if (digit < 0 || digit >= base) {
      // 1-based position in the typed number, counting the sign.
      return {
        kind: 'invalid',
        error: { code: 'invalid-char', char, index: index + 1, base },
      };
    }

    digitCount += 1;
    if (digitCount > MAX_DIGITS) {
      return { kind: 'invalid', error: { code: 'too-long', base, max: MAX_DIGITS } };
    }
    value = value * radix + BigInt(digit);
  }

  if (digitCount === 0) return { kind: 'invalid', error: { code: 'sign', base } };
  return { kind: 'valid', value: sign * value };
}

/** Renders an integer in the given base, using uppercase letters for 10-35. */
export function formatBase(value: bigint, base: Base): string {
  if (value === 0n) return '0';
  const negative = value < 0n;
  let current = negative ? -value : value;
  const radix = BigInt(base);
  let text = '';
  while (current > 0n) {
    const digit = Number(current % radix);
    text = DIGITS[digit] + text;
    current /= radix;
  }
  return negative ? `-${text}` : text;
}

/** Canonical strings for all five bases at once. */
export function formatAllBases(value: bigint): Record<Base, string> {
  return {
    2: formatBase(value, 2),
    8: formatBase(value, 8),
    10: formatBase(value, 10),
    16: formatBase(value, 16),
    24: formatBase(value, 24),
  };
}

export function emptyBaseValues(): Record<Base, string> {
  return { 2: '', 8: '', 10: '', 16: '', 24: '' };
}

/**
 * Converts a value typed in the `source` field to the canonical text of every
 * base. On success the typed field keeps the user's own spelling (leading
 * zeros, sign, separators), so editing is not disturbed; the other fields show
 * the canonical form. On `invalid`, callers keep the previous values.
 */
export function syncFromInput(raw: string, source: Base): BaseSyncResult {
  const parsed = parseBaseInput(raw, source);
  if (parsed.kind === 'empty') return { kind: 'empty' };
  if (parsed.kind === 'invalid') return { kind: 'invalid', error: parsed.error };

  const values = formatAllBases(parsed.value);
  values[source] = normalizeBaseInput(raw).toUpperCase();
  return { kind: 'valid', value: parsed.value, values };
}

/** The canonical spelling used once a field loses focus. */
export function canonicalizeInput(raw: string, source: Base): string | null {
  const parsed = parseBaseInput(raw, source);
  return parsed.kind === 'valid' ? formatBase(parsed.value, source) : null;
}
