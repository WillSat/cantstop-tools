import { parse, parseNumberAndBigInt, stringify } from 'lossless-json';
import Papa from 'papaparse';
import type { ParseError } from 'papaparse';

/** Both directions of the CSV / JSON converter. */
export type CsvJsonMode = 'csv-to-json' | 'json-to-csv';

/** Delimiter used when reading CSV. `auto` lets Papa Parse detect it. */
export type CsvDelimiter = 'auto' | ',' | ';' | '\t' | '|';

export interface CsvJsonOptions {
  /** Treat the first CSV row as field names (CSV → JSON). */
  header: boolean;
  delimiter: CsvDelimiter;
}

/** Copy is produced as EN/ZH pairs in the library and resolved with `t()` at render time. */
export interface LocalizedMessage {
  en: string;
  zh: string;
}

export interface ConversionResult {
  output: string;
  /** Number of data rows (not counting a header row). */
  rows: number;
  columns: number;
  warnings: LocalizedMessage[];
  /** Whether the CSV side of this conversion has a header row. Used by "swap". */
  headerRow: boolean;
}

export type ConversionOutcome =
  { ok: true; result: ConversionResult } | { ok: false; error: LocalizedMessage };

/** Input is rejected above this size so the synchronous conversion can't freeze the tab. */
export const MAX_INPUT_CHARS = 2_000_000;
export const MAX_ROWS = 100_000;
export const MAX_COLUMNS = 1_000;
export const MAX_OUTPUT_CHARS = 12_000_000;

export const DEFAULT_CSV_JSON_OPTIONS: CsvJsonOptions = { header: true, delimiter: 'auto' };

const csvDefaults = {
  comma: ',',
  crlf: '\r\n',
} as const;

function message(en: string, zh: string): LocalizedMessage {
  return { en, zh };
}

function fail(error: LocalizedMessage): ConversionOutcome {
  return { ok: false, error };
}

function formatLimit(value: number): string {
  return value.toLocaleString('en-US');
}

function tooLargeInput(): LocalizedMessage {
  return message(
    `Input is too large. The limit is ${formatLimit(MAX_INPUT_CHARS)} characters.`,
    `输入内容过大，上限为 ${formatLimit(MAX_INPUT_CHARS)} 个字符。`,
  );
}

function tooManyRows(limit = MAX_ROWS): LocalizedMessage {
  return message(
    `Too many rows. The limit is ${formatLimit(limit)} rows.`,
    `行数过多，上限为 ${formatLimit(limit)} 行。`,
  );
}

function tooManyColumns(limit = MAX_COLUMNS): LocalizedMessage {
  return message(
    `Too many columns. The limit is ${formatLimit(limit)} columns.`,
    `列数过多，上限为 ${formatLimit(limit)} 列。`,
  );
}

/* ------------------------------------------------------------------ */
/*  CSV → JSON                                                         */
/* ------------------------------------------------------------------ */

function countOccurrences(text: string, needle: string): number {
  let count = 0;
  let index = text.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = text.indexOf(needle, index + needle.length);
  }
  return count;
}

function csvParseWarning(error: ParseError): LocalizedMessage {
  // The parser is run without its own header mode, so `row` maps to a 1-based line.
  const lineNumber = typeof error.row === 'number' ? error.row + 1 : null;
  const suffixEn = lineNumber === null ? '' : ` near line ${lineNumber}`;
  const suffixZh = lineNumber === null ? '' : `（第 ${lineNumber} 行附近）`;

  switch (error.code) {
    case 'UndetectableDelimiter':
      return message(
        'No delimiter was detected; commas were used.',
        '未检测到分隔符，已按逗号解析。',
      );
    case 'InvalidQuotes':
      return message(
        `Unexpected quote character${suffixEn}. Check the quoting around that line.`,
        `检测到异常引号${suffixZh}，请检查该行的引号写法。`,
      );
    case 'MissingQuotes':
      return message(
        `Unclosed quoted field${suffixEn}; the parser read to the end of the input.`,
        `引号未闭合${suffixZh}，解析器已读取到输入末尾。`,
      );
    case 'TooFewFields':
    case 'TooManyFields':
      return message(
        `A row${suffixEn} has a different number of fields than the header.`,
        `某行的字段数与表头不一致${suffixZh}。`,
      );
    default:
      return message(
        `The CSV parser reported a problem${suffixEn}.`,
        `CSV 解析出现问题${suffixZh}。`,
      );
  }
}

/** Turns repeated header names (and blanks) into unique keys such as `name (2)`. */
function normalizeHeaders(rawHeader: string[], columnCount: number): string[] {
  const used = new Set<string>();
  const headers: string[] = [];

  for (let index = 0; index < columnCount; index += 1) {
    const raw = index < rawHeader.length ? rawHeader[index] : '';
    const base = raw.trim().length > 0 ? raw : `Column ${index + 1}`;
    let name = base;
    let suffix = 2;
    while (used.has(name)) {
      name = `${base} (${suffix})`;
      suffix += 1;
    }
    used.add(name);
    headers.push(name);
  }

  return headers;
}

function maxCells(rows: string[][]): number {
  let max = 0;
  for (const row of rows) {
    if (row.length > max) max = row.length;
  }
  return max;
}

function csvToJson(input: string, options: CsvJsonOptions): ConversionOutcome {
  const text = input.replace(/^\uFEFF/, '');
  if (text.trim().length === 0) {
    return fail(message('Paste some CSV first.', '请先粘贴 CSV 内容。'));
  }
  if (text.length > MAX_INPUT_CHARS) return fail(tooLargeInput());

  // A cheap pre-check: millions of tiny rows would allocate a huge array before
  // the row limit below could reject them.
  if (countOccurrences(text, '\n') > MAX_ROWS * 4) return fail(tooManyRows());

  const parsed = Papa.parse<string[]>(text, {
    delimiter: options.delimiter === 'auto' ? undefined : options.delimiter,
    delimitersToGuess: [',', '\t', ';', '|'],
    skipEmptyLines: true,
    dynamicTyping: false,
  });

  const rows = parsed.data;
  if (rows.length === 0) {
    return fail(message('No rows were found in the CSV.', 'CSV 中没有解析到数据行。'));
  }
  if (rows.length > MAX_ROWS) return fail(tooManyRows());

  const warnings: LocalizedMessage[] = [];
  const singleColumn = rows.every((row) => row.length <= 1);
  let suppressedWarnings = 0;
  for (const error of parsed.errors) {
    // A single-column file legitimately has no delimiter to detect.
    if (error.code === 'UndetectableDelimiter' && singleColumn) continue;
    if (warnings.length >= 5) {
      suppressedWarnings += 1;
      continue;
    }
    warnings.push(csvParseWarning(error));
  }

  let data: unknown[];
  let columns: number;

  const widest = maxCells(rows);
  if (options.header) {
    const headerRow = rows[0];
    const dataRows = rows.slice(1);

    if (widest > MAX_COLUMNS) return fail(tooManyColumns());

    const columnCount = Math.max(headerRow.length, widest);
    const headers = normalizeHeaders(headerRow, columnCount);
    if (widest > headerRow.length) {
      warnings.push(
        message(
          `Data rows have more fields than the header row, so ${widest - headerRow.length} extra column(s) were added as "Column N".`,
          `数据行的字段多于表头，已补充 ${widest - headerRow.length} 个名为“Column N”的列。`,
        ),
      );
    }
    if (dataRows.length === 0) {
      warnings.push(
        message(
          'The header row was parsed, but there are no data rows yet.',
          '已解析表头，但还没有数据行。',
        ),
      );
    }

    data = dataRows.map((row) => {
      // Null-prototype objects keep header names such as "__proto__" as plain data.
      const record: Record<string, string> = Object.create(null);
      for (let index = 0; index < headers.length; index += 1) {
        if (index < row.length) record[headers[index]] = row[index];
      }
      return record;
    });
    columns = headers.length;
  } else {
    if (widest > MAX_COLUMNS) return fail(tooManyColumns());
    data = rows;
    columns = widest;
  }

  if (suppressedWarnings > 0) {
    warnings.push(
      message(
        `${formatLimit(suppressedWarnings)} more parser warning(s) were suppressed.`,
        `另有 ${formatLimit(suppressedWarnings)} 条解析提示未显示。`,
      ),
    );
  }

  const output = JSON.stringify(data, null, 2);
  if (output.length > MAX_OUTPUT_CHARS) {
    return fail(
      message(
        `The JSON output is too large to display (${formatLimit(MAX_OUTPUT_CHARS)} character limit).`,
        `JSON 输出过大，无法显示（上限 ${formatLimit(MAX_OUTPUT_CHARS)} 个字符）。`,
      ),
    );
  }

  return {
    ok: true,
    result: {
      output,
      rows: data.length,
      columns,
      warnings,
      headerRow: options.header,
    },
  };
}

/* ------------------------------------------------------------------ */
/*  JSON → CSV                                                         */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Nested objects/arrays are serialised as compact JSON before CSV quoting. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  switch (typeof value) {
    case 'string':
      return value;
    case 'bigint':
      return String(value);
    case 'number':
      return Number.isFinite(value) ? String(value) : '';
    case 'boolean':
      return value ? 'true' : 'false';
    default:
      return stringify(value) ?? '';
  }
}

function invalidJsonMessage(error: unknown): LocalizedMessage {
  const detail = error instanceof Error ? error.message : '';
  return message(
    detail ? `Invalid JSON: ${detail}` : 'Invalid JSON. Check the syntax and try again.',
    detail ? `JSON 格式有误：${detail}` : 'JSON 格式有误，请检查语法后重试。',
  );
}

function jsonToCsv(input: string): ConversionOutcome {
  const text = input.replace(/^\uFEFF/, '');
  if (text.trim().length === 0) {
    return fail(message('Paste some JSON first.', '请先粘贴 JSON 内容。'));
  }
  if (text.length > MAX_INPUT_CHARS) return fail(tooLargeInput());

  let parsed: unknown;
  try {
    parsed = parse(text, null, parseNumberAndBigInt);
  } catch (error) {
    return fail(invalidJsonMessage(error));
  }

  if (!Array.isArray(parsed)) {
    return fail(
      message(
        'Top-level JSON must be an array of objects or an array of arrays.',
        '顶层 JSON 必须是对象数组或数组的数组。',
      ),
    );
  }
  return rowsToCsv(parsed);
}

export function rowsToCsv(parsed: unknown[]): ConversionOutcome {
  if (parsed.length === 0) {
    return fail(
      message('The JSON array is empty; add at least one item.', 'JSON 数组为空，请至少保留一项。'),
    );
  }
  if (parsed.length > MAX_ROWS) return fail(tooManyRows());

  const first = parsed[0];
  const objectRows = isRecord(first);
  const arrayRows = Array.isArray(first);

  if (!objectRows && !arrayRows) {
    return fail(message('Item 1 must be an object or an array.', '第 1 项必须是对象或数组。'));
  }

  for (let index = 1; index < parsed.length; index += 1) {
    const item = parsed[index];
    if (objectRows && !isRecord(item)) {
      return fail(
        message(
          `Item ${index + 1} is not an object. When the first item is an object, every item must be an object.`,
          `第 ${index + 1} 项不是对象。首项为对象时，每一项都必须是对象。`,
        ),
      );
    }
    if (arrayRows && !Array.isArray(item)) {
      return fail(
        message(
          `Item ${index + 1} is not an array. When the first item is an array, every item must be an array.`,
          `第 ${index + 1} 项不是数组。首项为数组时，每一项都必须是数组。`,
        ),
      );
    }
  }

  // Bound the padded grid before allocating every cell of a sparse input.
  const tooManyCells = () =>
    fail(
      message(
        'The expanded table is too large. Reduce the rows or columns.',
        '展开后的表格过大，请减少行数或列数。',
      ),
    );
  let csv: string;
  let columns: number;
  let headerRow: boolean;

  if (objectRows) {
    const headers: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!isRecord(item)) continue;
      for (const key of Object.keys(item)) {
        if (!seen.has(key)) {
          seen.add(key);
          headers.push(key);
        }
      }
    }
    if (headers.length === 0) {
      return fail(
        message('No object keys were found to use as columns.', '没有找到可用作列名的对象字段。'),
      );
    }
    if (headers.length > MAX_COLUMNS) return fail(tooManyColumns());
    if (headers.length * parsed.length > MAX_OUTPUT_CHARS) return tooManyCells();

    // Rows are objects keyed by the union of headers, so Papa writes the header
    // row itself and fills missing keys with empty cells.
    const rows = parsed.map((item) => {
      const record = item as Record<string, unknown>;
      const row: Record<string, string> = Object.create(null);
      for (const header of headers)
        row[header] = Object.hasOwn(record, header) ? cellText(record[header]) : '';
      return row;
    });
    csv = Papa.unparse(rows, {
      columns: headers,
      delimiter: csvDefaults.comma,
      newline: csvDefaults.crlf,
    });
    columns = headers.length;
    headerRow = true;
  } else {
    const rows = parsed as unknown[][];
    let width = 0;
    for (const row of rows) {
      if (row.length > width) width = row.length;
    }
    if (width === 0) {
      return fail(message('Rows have no columns to export.', '数据行中没有可导出的列。'));
    }
    if (width > MAX_COLUMNS) return fail(tooManyColumns());
    if (width * parsed.length > MAX_OUTPUT_CHARS) return tooManyCells();

    const padded = rows.map((row) => {
      const cells = row.map(cellText);
      while (cells.length < width) cells.push('');
      return cells;
    });
    csv = Papa.unparse(padded, {
      delimiter: csvDefaults.comma,
      newline: csvDefaults.crlf,
    });
    columns = width;
    headerRow = false;
  }

  if (csv.length > MAX_OUTPUT_CHARS) {
    return fail(
      message(
        `The CSV output is too large to display (${formatLimit(MAX_OUTPUT_CHARS)} character limit).`,
        `CSV 输出过大，无法显示（上限 ${formatLimit(MAX_OUTPUT_CHARS)} 个字符）。`,
      ),
    );
  }

  return {
    ok: true,
    result: { output: csv, rows: parsed.length, columns, warnings: [], headerRow },
  };
}

/* ------------------------------------------------------------------ */
/*  Public entry point                                                 */
/* ------------------------------------------------------------------ */

export function convertCsvJson(
  input: string,
  mode: CsvJsonMode,
  options: CsvJsonOptions,
): ConversionOutcome {
  return mode === 'csv-to-json' ? csvToJson(input, options) : jsonToCsv(input);
}

export function oppositeCsvJsonMode(mode: CsvJsonMode): CsvJsonMode {
  return mode === 'csv-to-json' ? 'json-to-csv' : 'csv-to-json';
}
