import {
  parse as parseJson,
  parseNumberAndBigInt,
  stringify as stringifyJson,
} from 'lossless-json';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import {
  convertCsvJson,
  rowsToCsv,
  MAX_INPUT_CHARS,
  type CsvDelimiter,
  type CsvJsonOptions,
  type LocalizedMessage,
} from './csvJson';

/**
 * Conversions between the four formats used by the merged data converter.
 * CSV is handled through the existing RFC 4180 implementation; the structured
 * formats share one parse/serialize path so every pair behaves consistently.
 */

export type DataFormat = 'csv' | 'json' | 'yaml' | 'properties';

export type DataMessage = LocalizedMessage;

export interface CsvOptions {
  header: boolean;
  delimiter: CsvDelimiter;
}

export interface ConversionStats {
  rows?: number;
  columns?: number;
  /** Whether the CSV side of the conversion has a header row. */
  headerRow?: boolean;
  lines: number;
}

export type DataConversion =
  | { ok: true; output: string; stats: ConversionStats; warnings: DataMessage[] }
  | { ok: false; error: DataMessage };

export const DEFAULT_CSV_OPTIONS: CsvOptions = { header: true, delimiter: 'auto' };

export { MAX_INPUT_CHARS };

export const FORMAT_LABELS: Record<DataFormat, string> = {
  csv: 'CSV',
  json: 'JSON',
  yaml: 'YAML',
  properties: 'Properties',
};

const FORMAT_EXTENSIONS: Record<DataFormat, string> = {
  csv: 'csv',
  json: 'json',
  yaml: 'yaml',
  properties: 'properties',
};

const FORMAT_MIME: Record<DataFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
  yaml: 'application/yaml',
  properties: 'text/plain',
};

export function formatExtension(format: DataFormat): string {
  return FORMAT_EXTENSIONS[format];
}

export function formatMime(format: DataFormat): string {
  return FORMAT_MIME[format];
}

export function detectFormatFromFileName(name: string): DataFormat | null {
  const extension = name.toLowerCase().split('.').pop() ?? '';
  if (extension === 'csv') return 'csv';
  if (extension === 'yaml' || extension === 'yml') return 'yaml';
  if (extension === 'json') return 'json';
  if (extension === 'properties' || extension === 'props') return 'properties';
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/* ------------------------------------------------------------------ */
/*  Structured formats                                                 */
/* ------------------------------------------------------------------ */

function unescapeProperties(raw: string): string {
  let output = '';
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (char !== '\\') {
      output += char;
      continue;
    }
    const next = raw[index + 1];
    if (next === undefined) {
      output += '\\';
      break;
    }
    index += 1;
    switch (next) {
      case 't':
        output += '\t';
        break;
      case 'n':
        output += '\n';
        break;
      case 'r':
        output += '\r';
        break;
      case 'f':
        output += '\f';
        break;
      case 'u': {
        const hex = raw.slice(index + 1, index + 5);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          output += String.fromCharCode(Number.parseInt(hex, 16));
          index += 4;
        } else {
          output += 'u';
        }
        break;
      }
      default:
        output += next;
    }
  }
  return output;
}

function trailingBackslashes(line: string): number {
  let count = 0;
  for (let index = line.length - 1; index >= 0 && line[index] === '\\'; index -= 1) {
    count += 1;
  }
  return count;
}

export function parseProperties(input: string): Record<string, string> {
  const physical = input.replace(/\r\n?/g, '\n').split('\n');
  const logical: string[] = [];
  let buffer = '';

  for (const rawLine of physical) {
    const line = buffer ? rawLine.replace(/^[ \t\f]+/, '') : rawLine;
    if (trailingBackslashes(line) % 2 === 1) {
      buffer += line.slice(0, -1);
      continue;
    }
    logical.push(buffer + line);
    buffer = '';
  }
  if (buffer) logical.push(buffer);

  const result: Record<string, string> = Object.create(null);

  for (const rawLine of logical) {
    const line = rawLine.replace(/^[ \t\f]+/, '');
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;

    let separator = -1;
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      if (char === '\\') {
        index += 1;
        continue;
      }
      if (char === '=' || char === ':' || char === ' ' || char === '\t' || char === '\f') {
        separator = index;
        break;
      }
    }

    let key: string;
    let value: string;

    if (separator === -1) {
      key = line;
      value = '';
    } else {
      key = line.slice(0, separator);
      let index = separator;
      while (index < line.length && /[ \t\f]/.test(line[index])) index += 1;
      if (line[index] === '=' || line[index] === ':') {
        index += 1;
        while (index < line.length && /[ \t\f]/.test(line[index])) index += 1;
      }
      value = line.slice(index);
    }

    writeProperty(result, unescapeProperties(key), unescapeProperties(value));
  }

  return result;
}

function escapePropertyKey(key: string): string {
  return key
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\f/g, '\\f')
    .replace(/([=:#! ])/g, '\\$1');
}

function escapePropertyValue(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\f/g, '\\f');
  return escaped.replace(/^ +/, (spaces) => spaces.replace(/ /g, '\\ '));
}

class PropertyConflict extends Error {}

function writeProperty(output: Record<string, string>, key: string, value: string) {
  if (Object.hasOwn(output, key)) throw new PropertyConflict(key);
  output[key] = value;
}

function flattenProperties(
  value: unknown,
  path: string | null,
  output: Record<string, string>,
  seen: WeakSet<object>,
) {
  if (Array.isArray(value) || isRecord(value)) {
    if (seen.has(value)) throw new Error('circular');
    seen.add(value);
    const entries = Object.entries(value);
    if (entries.length === 0 && path !== null) writeProperty(output, path, '');
    for (const [key, item] of entries) {
      flattenProperties(item, path === null ? key : `${path}.${key}`, output, seen);
    }
    seen.delete(value);
    return;
  }

  if (path === null) throw new Error('scalar-root');
  writeProperty(output, path, String(value ?? ''));
}

function conflictMessage(error: PropertyConflict): { ok: false; error: DataMessage } {
  return {
    ok: false,
    error: {
      en: `Duplicate Properties key “${error.message}”. Rename one of the conflicting fields.`,
      zh: `Properties 键名“${error.message}”重复，请重命名其中一个字段。`,
    },
  };
}

export function serializeProperties(value: unknown): string {
  if (!Array.isArray(value) && !isRecord(value)) {
    throw new Error('scalar-root');
  }
  const flat: Record<string, string> = Object.create(null);
  flattenProperties(value, null, flat, new WeakSet());
  const lines = Object.entries(flat).map(
    ([key, item]) => `${escapePropertyKey(key)}=${escapePropertyValue(item)}`,
  );
  return lines.length ? `${lines.join('\n')}\n` : '';
}

function parseStructured(
  input: string,
  format: Exclude<DataFormat, 'csv'>,
): { ok: true; value: unknown } | { ok: false; error: DataMessage } {
  try {
    const value =
      format === 'json'
        ? parseJson(input, null, parseNumberAndBigInt)
        : format === 'yaml'
          ? parseYaml(input, { intAsBigInt: true })
          : parseProperties(input);
    return { ok: true, value };
  } catch (error) {
    if (error instanceof PropertyConflict) return conflictMessage(error);
    const detail = error instanceof Error ? error.message.split('\n')[0] : String(error);
    return {
      ok: false,
      error: {
        en: `Could not parse ${FORMAT_LABELS[format]}: ${detail}`,
        zh: `无法解析 ${FORMAT_LABELS[format]}：${detail}`,
      },
    };
  }
}

function serializeStructured(
  value: unknown,
  format: Exclude<DataFormat, 'csv'>,
): { ok: true; output: string } | { ok: false; error: DataMessage } {
  try {
    if (format === 'json') {
      return { ok: true, output: `${stringifyJson(value ?? null, null, 2)}\n` };
    }
    if (format === 'yaml') {
      const output = stringifyYaml(value ?? null, { indent: 2, lineWidth: 0 });
      return { ok: true, output: output.endsWith('\n') ? output : `${output}\n` };
    }
    return { ok: true, output: serializeProperties(value) };
  } catch (error) {
    if (error instanceof PropertyConflict) return conflictMessage(error);
    const circular = error instanceof Error && error.message === 'circular';
    const scalarRoot = error instanceof Error && error.message === 'scalar-root';
    return {
      ok: false,
      error: circular
        ? {
            en: 'Cannot write properties for a circular structure.',
            zh: '无法把循环引用的数据转换为 Properties。',
          }
        : scalarRoot
          ? {
              en: 'Properties output needs an object or array at the top level.',
              zh: 'Properties 输出需要顶层是对象或数组。',
            }
          : {
              en: 'Could not serialize the converted data.',
              zh: '无法序列化转换后的数据。',
            },
    };
  }
}

/* ------------------------------------------------------------------ */
/*  CSV helpers                                                        */
/* ------------------------------------------------------------------ */

function toCsvJsonOptions(options: CsvOptions): CsvJsonOptions {
  return { header: options.header, delimiter: options.delimiter };
}

function parseCsv(
  input: string,
  options: CsvOptions,
):
  | { ok: true; value: unknown; rows: number; columns: number; warnings: DataMessage[] }
  | { ok: false; error: DataMessage } {
  const outcome = convertCsvJson(input, 'csv-to-json', toCsvJsonOptions(options));
  if (!outcome.ok) return { ok: false, error: outcome.error };

  try {
    return {
      ok: true,
      value: JSON.parse(outcome.result.output),
      rows: outcome.result.rows,
      columns: outcome.result.columns,
      warnings: outcome.result.warnings,
    };
  } catch {
    return {
      ok: false,
      error: {
        en: 'Could not read the parsed CSV rows.',
        zh: '无法读取解析后的 CSV 数据。',
      },
    };
  }
}

function normalizeCsvRows(
  value: unknown,
): { ok: true; rows: unknown[] } | { ok: false; error: DataMessage } {
  if (isRecord(value)) {
    return { ok: true, rows: [value] };
  }

  if (!Array.isArray(value)) {
    return {
      ok: false,
      error: {
        en: 'CSV output needs an array of rows or an object.',
        zh: 'CSV 输出需要对象数组或单个对象。',
      },
    };
  }

  if (value.length === 0) {
    return {
      ok: false,
      error: {
        en: 'CSV output needs at least one row.',
        zh: 'CSV 输出至少需要一行数据。',
      },
    };
  }

  const first = value[0];
  if (isRecord(first) || Array.isArray(first)) {
    return { ok: true, rows: value };
  }

  const allScalar = value.every((item) => !isRecord(item) && !Array.isArray(item));
  if (!allScalar) {
    return {
      ok: false,
      error: {
        en: 'CSV rows must all be objects, all arrays, or all single values.',
        zh: 'CSV 各行必须统一为对象、数组或单值。',
      },
    };
  }

  return { ok: true, rows: value.map((item) => [item]) };
}

function serializeCsv(
  value: unknown,
):
  | { ok: true; output: string; rows: number; columns: number; headerRow: boolean }
  | { ok: false; error: DataMessage } {
  const normalized = normalizeCsvRows(value);
  if (!normalized.ok) return normalized;

  let outcome;
  try {
    outcome = rowsToCsv(normalized.rows);
  } catch {
    return {
      ok: false,
      error: {
        en: 'Could not serialize the rows for CSV output.',
        zh: '无法把数据序列化为 CSV 行。',
      },
    };
  }

  if (!outcome.ok) return { ok: false, error: outcome.error };

  return {
    ok: true,
    output: outcome.result.output,
    rows: outcome.result.rows,
    columns: outcome.result.columns,
    headerRow: outcome.result.headerRow,
  };
}

/* ------------------------------------------------------------------ */
/*  Public conversion                                                  */
/* ------------------------------------------------------------------ */

export function convertData(
  input: string,
  from: DataFormat,
  to: DataFormat,
  csvOptions: CsvOptions = DEFAULT_CSV_OPTIONS,
): DataConversion {
  if (input.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      error: {
        en: `Input is too large (max ${MAX_INPUT_CHARS.toLocaleString('en-US')} characters).`,
        zh: `输入过大（最多 ${MAX_INPUT_CHARS.toLocaleString('zh-CN')} 个字符）。`,
      },
    };
  }

  const normalizedInput = input.replace(/^\uFEFF/, '');
  let value: unknown;
  let warnings: DataMessage[] = [];
  let sourceStats: Partial<ConversionStats> = {};

  if (from === 'csv') {
    const parsed = parseCsv(normalizedInput, csvOptions);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    value = parsed.value;
    warnings = parsed.warnings;
    sourceStats = { rows: parsed.rows, columns: parsed.columns };
  } else {
    const parsed = parseStructured(normalizedInput, from);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    value = parsed.value;
  }

  if (to === 'csv') {
    const result = serializeCsv(value);
    if (!result.ok) return { ok: false, error: result.error };
    return {
      ok: true,
      output: result.output,
      stats: {
        rows: result.rows,
        columns: result.columns,
        headerRow: result.headerRow,
        lines: countLines(result.output),
      },
      warnings,
    };
  }

  const result = serializeStructured(value, to);
  if (!result.ok) return { ok: false, error: result.error };

  return {
    ok: true,
    output: result.output,
    stats: { ...sourceStats, lines: countLines(result.output) },
    warnings,
  };
}

function countLines(output: string): number {
  if (!output) return 0;
  return output.replace(/\n$/, '').split('\n').length;
}
