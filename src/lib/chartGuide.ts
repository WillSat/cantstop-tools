import { chartNames, type ChartType } from './chart';
import { axisDefaults, features, sample, type AxisSettings, type Figure } from './chartFigure';
import { t } from './i18n';

export const chartGroups = [
  { name: ['Trends & relationships', '趋势与关系'], types: ['line', 'area', 'scatter', 'ecdf'] },
  { name: ['Group comparisons', '组间比较'], types: ['bar', 'lollipop', 'paired', 'mean'] },
  { name: ['Distributions', '样本分布'], types: ['box', 'violin', 'strip', 'hist'] },
  { name: ['Composition & matrices', '构成与矩阵'], types: ['stacked', 'heat', 'pie', 'donut'] },
] as const;

export function chartName(type: ChartType) {
  return t(chartNames[type][0], chartNames[type][1]);
}
const purposes: Record<ChartType, [string, string]> = {
  line: [
    'Track a measurement over time or compare several trajectories.',
    '观察指标随时间的变化，比较多组趋势。',
  ],
  area: [
    'Emphasize the magnitude of a trend relative to zero.',
    '用填充面积突出一组数值相对零点的变化。',
  ],
  scatter: [
    'Check how two numeric variables vary together. Add a linear fit under Data.',
    '观察两个数值变量的关系，可在「数据」中开启线性拟合。',
  ],
  ecdf: [
    'Read the fraction of observations at or below any threshold.',
    '查看每组中小于或等于某个阈值的样本占比。',
  ],
  bar: [
    'Compare quantities across categories on a common zero baseline.',
    '从同一零点比较各类别的数值大小。',
  ],
  lollipop: [
    'Compare many categories with less ink than solid bars.',
    '用细线和端点比较多个类别，适合突出排名和差距。',
  ],
  paired: [
    'Follow each subject across repeated measurements, such as before and after.',
    '跟踪同一对象在多个条件下的变化，例如干预前后。',
  ],
  mean: [
    'Compare group means with either sample SD or standard error.',
    '比较各组均值，用标准差或标准误表示误差。',
  ],
  box: [
    'Compare medians, interquartile ranges and potential outliers.',
    '比较中位数、四分位距以及可能的离群值。',
  ],
  violin: [
    'Compare distribution shapes. Wider regions indicate greater density.',
    '比较分布形态，图形越宽的地方样本越密集。',
  ],
  strip: [
    'Show each observation, especially with small samples.',
    '逐点展示原始观测值，适合小样本。',
  ],
  hist: [
    'Explore peaks, spread and skew using equal-width bins.',
    '按等宽区间统计频数，观察峰值、离散程度和偏态。',
  ],
  stacked: [
    'Compare totals and the contributions of individual components.',
    '同时比较各类总量和内部构成。',
  ],
  heat: [
    'Find patterns in a numeric matrix using a shared color scale.',
    '用统一色阶呈现矩阵中的高低值与变化规律。',
  ],
  pie: ['Compare a few nonnegative parts of a whole.', '展示少量非负数值在整体中所占的比例。'],
  donut: [
    'Show shares around a center that can display the total.',
    '比较各部分占比，中心可显示总量。',
  ],
};
export function purpose(type: ChartType) {
  return t(...purposes[type]);
}

export function dataFormat(f: Figure) {
  const { type } = f;
  const mode = features(type);
  if (f.pairedError)
    return t(
      'Start with X, then alternate values and nonnegative errors. Leave both cells blank for a missing pair.',
      '首列为 X，之后按「数值、非负误差」成对排列。缺失时两格都留空。',
    );
  if (mode.circular)
    return t(
      'List up to 8 categories in column one. Select a complete, nonnegative value column with a positive total.',
      '首列最多 8 个类别。选择一个无空缺的非负数值列，总和须大于零。',
    );
  if (mode.heat)
    return t(
      'Start with row names. Supply a numeric matrix with column headers. Missing cells stay blank.',
      '首列为行名，首行为列名，中间填入矩阵数值。缺失值留空。',
    );
  if (type === 'paired')
    return t(
      'One subject per row. Each column after the ID is a measurement. Adjacent values are connected.',
      '每行一个对象，首列为编号，之后至少两列测量值。相邻测量值会连线。',
    );
  if (type === 'mean')
    return t(
      'Start with sample IDs. Each subsequent column is a group with at least two measurements.',
      '首列为样本编号，每个数值列代表一组，每组至少两个观测值。',
    );
  if (mode.grouped || type === 'hist' || type === 'ecdf')
    return t(
      'Start with sample IDs. Each numeric column is one group. Leave missing measurements blank.',
      '首列填样本编号，之后每列为一组观测值。各组样本数可以不同，缺失处留空。',
    );
  if (mode.xy && f.xMode !== 1) {
    if (f.xMode === 3)
      return t(
        'Use positive X values. Other columns are Y series.',
        '首列 X 值必须为正数，之后每列为一组 Y 值。',
      );
    if (type === 'scatter' || f.xMode === 2)
      return t(
        'Start with numeric X values, followed by one or more Y series. Include column headers.',
        '首行为表头，首列为数值 X，后续各列为对应的 Y 值。',
      );
    return t(
      'Include headers. Increasing numbers in column one use a numeric X axis. Blanks break lines.',
      '保留表头。首列为 X，递增数值按实际间距绘制。空值会断开连线。',
    );
  }
  return t(
    'Use column one for categories. Each remaining column is a named series.',
    '首列填类别，之后每列为一个系列，首行填写系列名称。',
  );
}

// Preserve the source when changing only the representation.
// Share axes only between plots with the same coordinate semantics.
function axisGroup(type: ChartType): ChartType {
  if (type === 'scatter') return 'line';
  if (features(type).grouped) return 'box';
  if (type === 'lollipop') return 'bar';
  if (type === 'donut') return 'pie';
  return type;
}

export function changeKind(f: Figure, type: ChartType): Partial<Figure> {
  if (type === f.type) return {};
  const origin = axisGroup(f.type),
    target = axisGroup(type);
  if (origin === target) return { type };
  const current = Object.fromEntries(
    Object.keys(axisDefaults).map((key) => [key, f[key as keyof AxisSettings]]),
  ) as AxisSettings;
  const axesByKind = { ...f.axesByKind, [origin]: current };
  const previous = axesByKind[target];
  if (previous) return { type, axesByKind, ...previous };
  const fromFrequency = origin === 'hist' || origin === 'ecdf';
  const frequency = type === 'hist' || type === 'ecdf';
  return {
    ...axisDefaults,
    type,
    axesByKind,
    xTitle:
      fromFrequency || frequency || features(type).grouped || features(type).heat ? '' : f.xTitle,
    yTitle: frequency
      ? type === 'hist'
        ? t('Count', '频数')
        : t('Cumulative proportion', '累积比例')
      : fromFrequency
        ? ''
        : f.yTitle,
  };
}

export function guideSample(type: ChartType) {
  const mode = features(type);
  const preset = sample(
    mode.circular ? 5 : mode.heat ? 4 : type === 'scatter' ? 3 : mode.xy ? 0 : 1,
  );
  const f = { ...preset, ...changeKind(preset, type), axesByKind: {} };
  if (['stacked', 'bar', 'lollipop'].includes(type)) {
    f.input =
      t('Site,Spring,Autumn', '站点,春季,秋季') + '\nA,12,21\nB,24,17\nC,19,24\nD,32,16\nE,22,14';
    f.yTitle = t('Count', '数量');
  }
  if (type === 'paired')
    f.input =
      t('ID,Before,After', '编号,干预前,干预后') +
      '\n01,21,15\n02,16,9\n03,12,18\n04,18,8\n05,24,20\n06,15,14';
  return f;
}
