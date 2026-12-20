import Papa from 'papaparse';
import { t } from './i18n';

export type ChartType = 'line' | 'bar' | 'pie';
export interface ChartData {
  names: string[];
  labels: string[];
  rows: (number | null)[][];
}
export const palettes = [
  ['#216958', '#d26d37', '#476cb4', '#ad496d', '#967324', '#695593', '#158998', '#824c33'],
  ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9', '#242424', '#978418'],
  ['#25417e', '#068987', '#587ac0', '#62a242', '#673aba', '#0aadd4', '#394346', '#916b94'],
  ['#a43748', '#df8623', '#834177', '#af5820', '#dc617b', '#8e7521', '#602e3d', '#e24f23'],
  ['#242424', '#747474', '#494949', '#999999', '#343434', '#838383', '#585858', '#ababab'],
];
export const dashes = ['', '10 6', '2 5', '11 5 2 5', '18 5', '7 4 2 4 2 4'];
export interface SeriesStyle {
  color: string;
  dash: number;
  marker: number;
  curve: number;
}
export function parseChart(input: string): ChartData | string {
  const invalid = t(
    'Add a header, a label column and 1–8 numeric columns.',
    '请提供表头、首列分类和 1 至 8 列数值。',
  );
  if (input.length > 500000)
    return t('Keep the input under 500,000 characters.', '请将输入控制在 50 万字符以内。');
  const { data, errors } = Papa.parse<string[]>(input, {
    skipEmptyLines: 'greedy',
    delimiter: input.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : '',
    delimitersToGuess: ['\t', ',', ';'],
  });
  if (errors.length || data.length < 2) return invalid;
  const names = data[0].slice(1).map((s) => s.trim());
  if (
    !names.length ||
    names.length > 8 ||
    names.some((s) => !s) ||
    new Set(names).size !== names.length
  )
    return invalid;
  if (data.length > 501) return t('Use up to 500 data rows.', '最多可绘制 500 行数据。');
  const labels: string[] = [],
    rows: ChartData['rows'] = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i].map((v) => v.trim());
    if (!row[0] || row.length !== names.length + 1)
      return t(
        'Check the label and column count in row ' + (i + 1) + '.',
        '请检查第 ' + (i + 1) + ' 行的分类及列数。',
      );
    labels.push(row[0]);
    const values = row.slice(1).map((v) => {
      if (!v) return null;
      const raw = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v) ? v.replaceAll(',', '') : v;
      return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) ? Number(raw) : NaN;
    });
    if (
      values.some(
        (v) =>
          v !== null &&
          (!Number.isFinite(v) || Math.abs(v) > 1e15 || (v !== 0 && Math.abs(v) < 1e-12)),
      )
    )
      return t(
        'Check numeric values in row ' + (i + 1) + ' (range 10⁻¹² to 10¹⁵ or zero).',
        '请检查第 ' + (i + 1) + ' 行的数值（绝对值范围 10⁻¹² 至 10¹⁵ 或零）。',
      );
    rows.push(values);
  }
  if (names.some((_, j) => rows.every((row) => row[j] === null))) return invalid;
  return { names, labels, rows };
}

export function chartScale(rows: ChartData['rows'], bars: boolean) {
  const numbers = rows.flat().filter((v) => v !== null);
  let lo = Math.min(...numbers),
    hi = Math.max(...numbers);
  if (bars || hi - lo < Math.max(Math.abs(lo), Math.abs(hi)) * 1e-3 || lo === hi) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (lo === hi) hi = 1;
  const raw = (hi - lo) / 5;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= raw) ?? 10) * unit;
  const min = Math.floor(lo / step) * step,
    max = Math.ceil(hi / step) * step;
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) =>
    Number((min + i * step).toPrecision(12)),
  );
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
