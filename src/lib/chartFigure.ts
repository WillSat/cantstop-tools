import {
  chartNumber,
  palettes,
  parseChart,
  type ChartData,
  type ChartType,
  type SeriesStyle,
} from './chart';
import { axis, histogram, summarize, formatTicks } from './chartStats';
import { fontDefaults } from './chartFonts';
import { t } from './i18n';

export interface Annotation {
  icon: string;
  text: string;
  color: string;
  size: number;
  rotation: number;
  x: number;
  y: number;
}
export const axisDefaults = {
  xTitle: '',
  yTitle: '',
  xMode: 0,
  logY: false,
  xLower: '',
  xUpper: '',
  lower: '',
  upper: '',
  reference: '',
  referenceLabel: '',
};
export type AxisSettings = typeof axisDefaults;
export const defaults = {
  type: 'line' as ChartType,
  input: '',
  heading: '',
  ...axisDefaults,
  axesByKind: {} as Partial<Record<ChartType, AxisSettings>>,
  panel: '',
  column: 0,
  palette: 0,
  edits: {} as Record<string, Partial<SeriesStyle>>,
  notes: [] as Annotation[],
  height: 520,
  font: 0,
  ...fontDefaults,
  fontSize: 17,
  grid: 1,
  frame: 1,
  legend: 0,
  tilt: false,
  transparent: false,
  ticks: 5,
  bars: 75,
  hole: 55,
  bins: 10,
  smoothing: 1,
  raw: true,
  error: 0,
  pairedError: 0,
  trend: false,
  labels: false,
  heatScale: 0,
  facets: false,
  fill: 20,
};
export type Figure = typeof defaults;
export type UpdateFigure = (patch: Partial<Figure>) => void;
export function features(type: ChartType) {
  const circular = type === 'pie' || type === 'donut';
  const heat = type === 'heat';
  const grouped = ['box', 'violin', 'strip', 'paired', 'mean'].includes(type);
  const xy = ['line', 'area', 'scatter'].includes(type);
  const baseline = ['bar', 'stacked', 'area', 'lollipop', 'hist', 'ecdf'].includes(type);
  return {
    circular,
    heat,
    grouped,
    xy,
    baseline,
    cartesian: !circular && !heat,
    log: !baseline && !heat && !circular,
    errors: ['line', 'bar', 'scatter'].includes(type),
    strokes: xy || type === 'ecdf',
    markers: xy || grouped || type === 'lollipop',
  };
}

export function examples() {
  return [
    {
      name: t('Learning curves', '学习曲线'),
      type: 'line',
      xTitle: t('Training epoch', '训练轮次'),
      yTitle: t('Accuracy (%)', '准确率 (%)'),
      input:
        t('Epoch\tModel\tRef A\tRef B', '轮次\t模型\t基线 A\t基线 B') +
        '\n0\t52\t49\t46\n10\t68\t58\t53\n20\t76\t65\t59\n30\t79\t67\t62\n40\t88\t76\t68\n50\t91\t79\t72\n60\t90\t78\t70\n70\t94\t82\t74',
    },
    {
      name: t('Sample distributions', '样本分布'),
      type: 'violin',
      input:
        t('ID,Control,Low,Medium,High', '编号,对照,低,中,高') +
        '\n01,12,15,21,29\n02,8,12,23,26\n03,10,16,17,32\n04,13,22,25,24\n05,9,18,19,27\n06,11,14,21,36\n07,14,19,24,35\n08,12,16,17,32\n09,10,17,19,31\n10,23,14,24,28\n11,11,13,25,31\n12,13,17,19,30',
    },
    {
      name: t('Uncertainty bands', '误差带'),
      type: 'line',
      pairedError: 2,
      xTitle: t('Time (h)', '时间 (h)'),
      yTitle: t('Signal (a.u.)', '信号 (a.u.)'),
      input:
        t('Time,Group A,SD A,Group B,SD B', '时间,A 组,标准差 A,B 组,标准差 B') +
        '\n0,2,0.4,2,0.5\n1,3,0.6,2.5,0.5\n2,6,1,4,0.8\n3,10,1.6,5,1\n4,13,2,6,1.2\n5,14,2.2,6.5,1.4\n6,14.5,2,6.8,1.1',
    },
    {
      name: t('Linear fit', '线性拟合'),
      type: 'scatter',
      trend: true,
      xTitle: 'X',
      yTitle: 'Y',
      input:
        'X,A,B\n1,3,7\n1.5,5,6\n3,5,9\n3.5,8,7\n4,7,9\n5,11,7\n7,13,10\n8,14,10\n9,19,11\n10,17,13',
    },
    {
      name: t('Correlation matrix', '相关矩阵'),
      type: 'heat',
      labels: true,
      heatScale: 1,
      input:
        'ID,A,B,C,D,E,F\nA,1,.7,.3,-.6,.2,.1\nB,.7,1,.5,-.4,.1,.2\nC,.3,.5,1,.1,-.5,.4\nD,-.6,-.4,.1,1,.3,-.2\nE,.2,.1,-.5,.3,1,-.7\nF,.1,.2,.4,-.2,-.7,1',
    },
    {
      name: t('Composition', '成分占比'),
      type: 'donut',
      input: 'ID,%\nA,32\nB,28\nC,19\nD,14\nE,7',
    },
  ] satisfies (Partial<Figure> & { name: string; input: string; type: ChartType })[];
}
export function sample(index: number): Figure {
  const { name: _name, ...settings } = examples()[index];
  return { ...defaults, ...settings };
}

export function valueNames(data: ChartData, pairedError: number) {
  return data.names.filter((_, i) => !pairedError || i % 2 === 0);
}

// Bind overrides to named observations. Fall back to position for in-place renames.
function remap(f: Figure, before: ChartData, after: ChartData, pairedError: number) {
  const edits: Figure['edits'] = {};
  function match(prefix: string, oldNames: string[], names: string[]) {
    const available = new Map<string, number[]>();
    oldNames.forEach((name, i) => {
      if (!available.has(name)) available.set(name, []);
      available.get(name)!.push(i);
    });
    const positions = names.slice(0, 8).map((name) => available.get(name)?.shift());
    const used = new Set(positions);
    positions.forEach((old, i) => {
      if (old === undefined && names.length === oldNames.length && !used.has(i))
        positions[i] = old = i;
      if (old !== undefined && f.edits[prefix + old]) edits[prefix + i] = f.edits[prefix + old];
    });
    return positions;
  }
  const order = match('series', valueNames(before, f.pairedError), valueNames(after, pairedError));
  match('slice', before.labels, after.labels);
  const column = order.indexOf(f.column);
  return { edits, column: column < 0 ? 0 : column };
}

export function changePairing(f: Figure, pairedError: number): Partial<Figure> {
  const data = parseChart(f.input);
  return { pairedError, ...(typeof data === 'string' ? {} : remap(f, data, data, pairedError)) };
}

export function changeInput(
  f: Figure,
  input: string,
  lastData?: ChartData | null,
): Partial<Figure> {
  const patch: Partial<Figure> = { input };
  const before = lastData ?? parseChart(f.input);
  const after = parseChart(input);
  const example = examples().find((ex) => ex.input === f.input);
  if (
    example &&
    (!input.trim() ||
      (typeof before !== 'string' &&
        (typeof after !== 'string'
          ? after.names.every((name) => !before.names.includes(name))
          : input.split(/\r?\n/, 1)[0] !== f.input.split(/\r?\n/, 1)[0])))
  ) {
    if (f.xTitle === example.xTitle) patch.xTitle = '';
    if (f.yTitle === example.yTitle) patch.yTitle = '';
    if (example.pairedError) patch.pairedError = 0;
    patch.axesByKind = {};
  }
  if (typeof after === 'string') return patch;
  const pairing = patch.pairedError ?? f.pairedError;
  return {
    ...patch,
    ...(typeof before === 'string'
      ? { column: f.column < valueNames(after, pairing).length ? f.column : 0 }
      : remap(f, before, after, pairing)),
  };
}

function invalidBound(s: string) {
  return (
    !!s.trim() &&
    (!Number.isFinite(chartNumber(s.trim())) ||
      Math.abs(+s) > 1e16 ||
      (+s !== 0 && Math.abs(+s) < 1e-16))
  );
}
export function prepareFigure(f: Figure) {
  const parsed = parseChart(f.input);
  if (typeof parsed === 'string') return parsed;
  const { type } = f;
  const mode = features(type);
  const { labels } = parsed;
  const errorMode = mode.errors
    ? type === 'line'
      ? f.pairedError
      : Math.min(1, f.pairedError)
    : 0;
  if (
    f.pairedError &&
    (parsed.names.length % 2 ||
      parsed.rows.some((row) =>
        row.some(
          (v, i) => i % 2 === 1 && ((v === null) !== (row[i - 1] === null) || Number(v) < 0),
        ),
      ))
  )
    return t(
      'Use value, error pairs. Errors must be nonnegative. Leave both cells blank for a missing pair.',
      '请按「数值、误差」成对排列，误差不能为负，缺失时两个单元格都留空。',
    );
  const indices = parsed.names.map((_, i) => i).filter((i) => !f.pairedError || i % 2 === 0);
  const names = indices.map((i) => parsed.names[i]);
  const rows = parsed.rows.map((row) => indices.map((i) => row[i]));
  const errors = parsed.rows.map((row) => indices.map((i) => (errorMode ? (row[i + 1] ?? 0) : 0)));
  const columns = names.map((_, j) => rows.map((r) => r[j]).filter((v) => v !== null));
  const stats = columns.map(summarize);
  const distinct = f.labels ? [...new Set(columns.flat())] : [];
  const formatted = formatTicks(distinct);
  const valueLabels = new Map(distinct.map((v, i) => [v, formatted[i]]));
  const series = mode.circular ? labels : names;
  const slices = rows.map((r) => r[f.column]);
  if (
    mode.circular &&
    (rows.length > 8 ||
      slices.some((v) => v == null || v < 0) ||
      !slices.some((v) => Number(v) > 0))
  )
    return t(
      'Use up to 8 nonnegative values with no blanks and a positive total.',
      '最多支持 8 行，数值需非负、无空缺且总和大于零。',
    );
  if (type === 'mean' && stats.some((s) => s.n < 2))
    return t(
      'Use two or more samples per group for SD or SEM.',
      '计算标准差或标准误时，每组至少需要两个样本。',
    );
  if (type === 'paired' && names.length < 2)
    return t('Use at least two columns of paired measurements.', '配对图至少需要两列测量值。');
  const keys = series.map((_, i) => (mode.circular ? 'slice' : 'series') + i);
  const styles: SeriesStyle[] = keys.map((k, i) => ({
    color: palettes[f.palette][i],
    dash: 0,
    marker: i + 1,
    curve: 0,
    size: 5,
    width: 3,
    solid: i !== 1,
    opacity: 100,
    ...f.edits[k],
  }));
  if (mode.markers && type !== 'line' && type !== 'area')
    for (const style of styles) if (!style.marker) style.marker = 1;
  const log = mode.log && f.logY;
  const numeric = labels.map(chartNumber);
  const valid = numeric.every(
    (n) => Number.isFinite(n) && Math.abs(n) <= 1e15 && (!n || Math.abs(n) >= 1e-12),
  );
  const useNumbers =
    mode.xy &&
    f.xMode !== 1 &&
    (f.xMode > 1 ||
      type === 'scatter' ||
      (valid && numeric.every((v, i) => !i || v > numeric[i - 1])));
  if (useNumbers && (!valid || (f.xMode === 3 && numeric.some((n) => n <= 0))))
    return t(
      'Use numeric X values, strictly positive for log scales.',
      '请在首列输入数值，对数轴要求全部大于零。',
    );
  const hist = histogram(columns, f.bins);
  const xValues = useNumbers
    ? numeric
    : type === 'hist'
      ? [hist.min, hist.max]
      : type === 'ecdf'
        ? columns.flat()
        : null;
  if (
    xValues &&
    ([f.xLower, f.xUpper].some(invalidBound) ||
      (f.xLower.trim() && +f.xLower > Math.min(...xValues)) ||
      (f.xUpper.trim() && +f.xUpper < Math.max(...xValues)) ||
      (f.xMode === 3 && f.xLower.trim() && +f.xLower <= 0))
  ) {
    return t(
      'Check X limits. Include all observations and use positive limits for log scales.',
      '请检查 X 轴范围，需包含所有观测值，对数轴边界需为正数。',
    );
  }
  const xAxis = xValues
    ? axis(xValues, false, f.ticks, useNumbers && f.xMode === 3, f.xLower, f.xUpper)
    : null;
  if (xAxis && xAxis.max <= xAxis.min) return t('Increase the X axis range.', '请增大 X 轴范围。');
  const spread = stats.map((s) => (f.error ? s.sem : s.sd));
  let ys = rows.flatMap((row, i) =>
    row.flatMap((v, j) => (v === null ? [] : [v - errors[i][j], v + errors[i][j]])),
  );
  if (type === 'stacked')
    ys = rows.flatMap((row) => [
      row.reduce<number>((n, v) => n + Math.min(v ?? 0, 0), 0),
      row.reduce<number>((n, v) => n + Math.max(v ?? 0, 0), 0),
    ]);
  if (type === 'mean')
    ys = [...ys, ...stats.flatMap((s, i) => [s.mean - spread[i], s.mean + spread[i]])];
  if (type === 'hist') ys = hist.counts.flat();
  if (type === 'ecdf') ys = [0, 1];
  if (mode.baseline) ys.push(0);
  if (mode.cartesian && f.reference.trim()) ys.push(+f.reference);
  const lower = mode.cartesian ? f.lower : '',
    upper = mode.cartesian ? f.upper : '';
  if (log && (Math.min(...ys) <= 0 || [lower, upper].some((s) => s.trim() && +s <= 0)))
    return t(
      'Log Y requires positive data, intervals and limits.',
      '对数 Y 轴要求数据、区间及边界均大于零。',
    );
  if (
    [lower, upper, ...(mode.cartesian ? [f.reference] : [])].some(invalidBound) ||
    (lower.trim() && +lower > Math.min(...ys)) ||
    (upper.trim() && +upper < Math.max(...ys))
  )
    return t(
      'Check Y limits and reference. Include all data and intervals.',
      '请检查 Y 轴与参考线，范围需包含所有数据和误差区间。',
    );
  const yAxis = axis(ys, mode.baseline, f.ticks, log, lower, upper);
  if (yAxis.max <= yAxis.min) return t('Increase the Y axis range.', '请增大 Y 轴范围。');
  return {
    names,
    labels,
    rows,
    series,
    keys,
    columns,
    valueLabels,
    stats,
    styles,
    slices: slices.map(Number),
    hist,
    numeric,
    xAxis,
    yAxis,
    spread,
    errors,
    errorMode,
  };
}
export type PlotData = Exclude<ReturnType<typeof prepareFigure>, string>;

export function plotLayout(f: Figure, series: number) {
  const facets = f.facets && features(f.type).xy && series > 1;
  const cols = facets ? 2 : 1;
  const rows = facets ? Math.ceil(series / cols) : 1;
  const offset = facets && f.heading ? 46 : 0;
  return { facets, cols, offset, height: (f.height * rows) / cols + offset };
}
