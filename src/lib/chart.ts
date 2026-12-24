import Papa from 'papaparse';
import { t } from './i18n';

export const chartNames = {
  line: ['Line', '折线图'],
  scatter: ['Scatter', '散点图'],
  area: ['Area', '面积图'],
  bar: ['Bars', '柱状图'],
  stacked: ['Stacked', '堆叠柱'],
  lollipop: ['Lollipop', '棒棒糖'],
  pie: ['Pie', '饼图'],
  donut: ['Donut', '环形图'],
  box: ['Box plot', '箱线图'],
  violin: ['Violin', '小提琴'],
  strip: ['Strip', '抖动图'],
  paired: ['Paired', '配对图'],
  mean: ['Mean ± error', '均值误差'],
  hist: ['Histogram', '直方图'],
  ecdf: ['ECDF', '累积分布'],
  heat: ['Heatmap', '热力图'],
} as const;
export type ChartType = keyof typeof chartNames;
export interface ChartData {
  names: string[];
  labels: string[];
  rows: (number | null)[][];
}
export const palettes = [
  ['#176ca4', '#d45832', '#139178', '#8054a1', '#d09219', '#b14b76', '#495778', '#72a239'],
  ['#216958', '#d26d37', '#476cb4', '#ad496d', '#967324', '#695593', '#158998', '#824c33'],
  ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9', '#242424', '#978418'],
  ['#25417e', '#068987', '#587ac0', '#62a242', '#673aba', '#0aadd4', '#394346', '#916b94'],
  ['#a43748', '#df8623', '#834177', '#af5820', '#dc617b', '#8e7521', '#602e3d', '#e24f23'],
  ['#473b80', '#346a9b', '#21918c', '#65bc5e', '#c2be30', '#884479', '#235a45', '#635544'],
  ['#bd3849', '#4a6fa5', '#d69133', '#353f52', '#438471', '#825794', '#977455', '#80864b'],
  ['#242424', '#747474', '#494949', '#999999', '#343434', '#838383', '#585858', '#ababab'],
];
export const dashes = ['', '10 6', '2 5', '11 5 2 5', '18 5', '7 4 2 4 2 4'];
export interface SeriesStyle {
  color: string;
  dash: number;
  marker: number;
  curve: number;
  size: number;
  width: number;
  solid: boolean;
  opacity: number;
}
export function chartNumber(raw: string) {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return NaN;
  const value = Number(raw);
  // Reject non-zero mantissas lost to underflow instead of plotting a false zero.
  return value === 0 && /[1-9]/.test(raw.split(/e/i, 1)[0]) ? NaN : value;
}

export function readCells(input: string) {
  return Papa.parse<string[]>(input, {
    skipEmptyLines: 'greedy',
    delimiter: input.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : '',
    delimitersToGuess: ['\t', ',', ';'],
  });
}
export function parseChart(input: string): ChartData | string {
  const parsed = validateChart(input);
  return 'problem' in parsed ? parsed.problem : parsed;
}

function issue(problem: string, row = -1, column = -1) {
  return { problem, row, column };
}
export function validateChart(input: string): ChartData | ReturnType<typeof issue> {
  if (input.length > 500000)
    return issue(t('Keep the input under 500,000 characters.', '请将输入控制在 50 万字符以内。'));
  const { data, errors } = readCells(input);
  if (errors.length || data.length < 2)
    return issue(
      t(
        'Add a header and at least one data row. Separate columns with tabs, commas or semicolons.',
        '请填写表头和至少一行数据，用制表符、逗号或分号分列。',
      ),
    );
  if (data.length > 501) return issue(t('Use up to 500 data rows.', '最多可绘制 500 行数据。'));
  return validateRows(data);
}

export function validateRows(data: string[][]): ChartData | ReturnType<typeof issue> {
  const names = data[0].slice(1).map((s) => s.trim());
  if (!names.length || names.length > 8)
    return issue(
      t('Use a label column and 1–8 numeric columns.', '首列为标签，后面需要 1 至 8 列数值。'),
      0,
    );
  const header = names.findIndex((name, i) => !name || names.indexOf(name) !== i);
  if (header !== -1)
    return issue(
      t(
        'Give each numeric column a unique name. Check column ' + (header + 2) + '.',
        '请给数值列填写不重复的表头，检查第 ' + (header + 2) + ' 列。',
      ),
      0,
      header + 1,
    );
  const labels: string[] = [],
    rows: ChartData['rows'] = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i].map((v) => v.trim());
    if (row.length !== names.length + 1)
      return issue(
        t(
          'Row ' +
            (i + 1) +
            ' needs ' +
            (names.length + 1) +
            ' columns. Keep the separator for a missing value.',
          '第 ' + (i + 1) + ' 行应有 ' + (names.length + 1) + ' 列，缺失值也需保留分隔符。',
        ),
        i,
      );
    if (!row[0])
      return issue(
        t(
          'Add a label in the first column of row ' + (i + 1) + '.',
          '请填写第 ' + (i + 1) + ' 行的首列标签。',
        ),
        i,
        0,
      );
    labels.push(row[0]);
    const values = row.slice(1).map((v) => {
      if (!v) return null;
      const raw = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v) ? v.replaceAll(',', '') : v;
      return chartNumber(raw);
    });
    const invalid = values.findIndex(
      (v) =>
        v !== null &&
        (!Number.isFinite(v) || Math.abs(v) > 1e15 || (v !== 0 && Math.abs(v) < 1e-12)),
    );
    if (invalid !== -1) {
      const address = String.fromCharCode(66 + invalid) + (i + 1);
      return issue(
        t(
          'Check cell ' +
            address +
            '. Use zero, a number with magnitude 10⁻¹² to 10¹⁵, or leave it blank.',
          '请检查 ' + address + '，填写零或绝对值在 10⁻¹² 至 10¹⁵ 的数值，缺失时留空。',
        ),
        i,
        invalid + 1,
      );
    }
    rows.push(values);
  }
  const empty = names.findIndex((_, j) => rows.every((row) => row[j] === null));
  if (empty !== -1)
    return issue(
      t(
        'Add a value in column ' + (empty + 2) + ' or remove that column.',
        '请在第 ' + (empty + 2) + ' 列填写数值，或删除该列。',
      ),
      1,
      empty + 1,
    );
  return { names, labels, rows };
}

export function chartScale(rows: ChartData['rows'], bars: boolean, count = 5) {
  const numbers = rows.flat().filter((v) => v !== null);
  let lo = Math.min(...numbers),
    hi = Math.max(...numbers);
  if (bars) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.05 || 1;
    if (!bars) lo -= pad;
    hi += pad;
  }
  // Keep small differences visible at large offsets, without generating sub-ULP steps.
  const raw = Math.max((hi - lo) / count, Math.max(Math.abs(lo), Math.abs(hi)) * Number.EPSILON);
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= raw) ?? 10) * unit;
  let first = Math.floor(lo / step),
    last = Math.ceil(hi / step);
  if (first * step > lo) first--;
  if (last * step < hi) last++;
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
  const min = ticks[0],
    max = ticks[ticks.length - 1];
  return { min, max, ticks };
}

export function linePath(points: ([number, number] | null)[], curve: number) {
  return points
    .map((point, i) => {
      if (!point) return '';
      const [x, y] = point;
      const prev = points[i - 1];
      if (!prev) return 'M' + x + ' ' + y;
      const mid = (prev[0] + x) / 2;
      if (curve === 1) return 'C' + mid + ' ' + prev[1] + ' ' + mid + ' ' + y + ' ' + x + ' ' + y;
      if (curve === 2) return 'H' + x + 'V' + y;
      return 'L' + x + ' ' + y;
    })
    .join('');
}
