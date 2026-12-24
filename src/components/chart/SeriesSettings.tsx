import { palettes, dashes, type SeriesStyle } from '../../lib/chart';
import { features, type Figure, type PlotData, type UpdateFigure } from '../../lib/chartFigure';
import { regression, formatTick } from '../../lib/chartStats';
import { t } from '../../lib/i18n';
import { CheckIcon, ArrowRightIcon, RotateCcwIcon, SlidersIcon } from '../icons';
import { Button } from '../ui/Button';
import { Marker } from './ChartIcons';

type Props = { f: Figure; set: UpdateFigure };

export function Palettes({ f, set }: Props) {
  const names = [
    t('Research', '学术'),
    t('Studio', '经典'),
    t('Colorblind friendly', '色觉友好'),
    t('Lagoon', '湖蓝'),
    t('Sunset', '落日'),
    t('Spectrum', '光谱'),
    t('Print', '印刷'),
    t('Grayscale', '灰阶'),
  ];
  return (
    <div role="group" aria-label={t('Palette', '配色方案')} className="palette-strip">
      <div className="palette-caption">
        <h3>{t('Palette', '配色方案')}</h3>
        {Object.values(f.edits).some((s) => s.color) && (
          <span>{t('Switching replaces custom colors.', '切换将覆盖自定义颜色')}</span>
        )}
      </div>
      {palettes.map((colors, i) => (
        <button
          key={i}
          aria-pressed={i === f.palette}
          onClick={() =>
            set({
              palette: i,
              edits: Object.fromEntries(
                Object.entries(f.edits).map(([k, { color: _color, ...rest }]) => [k, rest]),
              ),
            })
          }
          title={names[i]}
        >
          <span className="swatch">
            {colors.slice(0, 5).map((color) => (
              <span className="flex-1" key={color} style={{ background: color }} />
            ))}
          </span>
          <span className="inline-flex items-center gap-0.5">
            {i === f.palette && <CheckIcon size={12} />}
            {names[i]}
          </span>
        </button>
      ))}
    </div>
  );
}

export function SeriesSettings({
  f,
  d,
  set,
  preview,
}: Props & { d: PlotData; preview: () => void }) {
  const mode = features(f.type);
  const fit = f.type === 'scatter' && f.trend && !f.logY && f.xMode !== 3 && !!d.xAxis;
  const markers = [
    t('None', '无'),
    t('Circle', '圆形'),
    t('Square', '方形'),
    t('Triangle', '三角形'),
    t('Diamond', '菱形'),
    t('Inverted', '倒三角'),
    t('Plus', '加号'),
    t('Cross', '叉号'),
    t('Hexagon', '六边形'),
    t('Star', '五角星'),
    t('Right', '右三角'),
    t('Left', '左三角'),
    t('Pentagon', '五边形'),
    t('Asterisk', '星号'),
    t('Horizontal', '横线'),
    t('Vertical', '竖线'),
  ];
  const stroke = [
    t('Solid', '实线'),
    t('Dashed', '虚线'),
    t('Dotted', '点线'),
    t('Dash-dot', '点划线'),
    t('Long dash', '长虚线'),
    t('Dash-dot-dot', '双点划线'),
  ];
  const curve = [t('Straight', '直线'), t('Smooth', '平滑'), t('Step', '阶梯')];
  const showStroke = mode.strokes && (f.type !== 'scatter' || fit);
  return (
    <section className="series-settings" id="plot-series" tabIndex={-1}>
      <div className="series-top">
        <h2 className="flex items-center gap-2">
          <SlidersIcon size={17} />
          {mode.circular ? t('Slices', '扇区颜色') : t('Series', '系列样式')}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcwIcon size={14} />}
          onClick={() => set({ edits: {} })}
        >
          {t('Reset styles', '重置样式')}
        </Button>
        <Button variant="secondary" size="sm" onClick={preview}>
          {t('Back to preview', '返回预览')}
          <ArrowRightIcon className="-rotate-90" size={14} />
        </Button>
      </div>
      {d.series.map((name, i) => {
        const s = d.styles[i],
          key = d.keys[i];
        function edit(patch: Partial<SeriesStyle>) {
          set({ edits: { ...f.edits, [key]: { ...f.edits[key], ...patch } } });
        }
        function option(prop: 'curve' | 'dash' | 'marker', label: string, items: string[]) {
          return (
            <label>
              {label}
              <select
                aria-label={name + ' · ' + label}
                value={s[prop]}
                onChange={(e) => edit({ [prop]: +e.target.value })}
              >
                {items.map((v, k) => (
                  <option
                    key={k}
                    value={k}
                    disabled={!k && prop === 'marker' && !['line', 'area'].includes(f.type)}
                  >
                    {v}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        function slider(
          prop: 'width' | 'size' | 'opacity',
          label: string,
          min: number,
          max: number,
        ) {
          return (
            <label>
              <span className="flex items-center justify-between gap-1">
                {label}
                <output>
                  {s[prop]}
                  {prop === 'opacity' ? '%' : ''}
                </output>
              </span>
              <input
                aria-label={name + ' · ' + label}
                type="range"
                value={s[prop]}
                min={min}
                max={max}
                step={prop === 'width' ? 0.5 : 1}
                onChange={(e) => edit({ [prop]: +e.target.value })}
              />
            </label>
          );
        }
        const model = fit
          ? regression(
              d.rows.flatMap((row, j): [number, number][] =>
                row[i] === null ? [] : [[d.numeric[j], row[i]]],
              ),
            )
          : null;
        return (
          <div
            key={key}
            className={'series-row' + (!mode.markers && !showStroke ? ' compact' : '')}
          >
            <div className="series-id">
              <input
                type="color"
                aria-label={name + ' · ' + t('Color', '颜色')}
                value={s.color}
                onChange={(e) => edit({ color: e.target.value })}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium" title={name}>
                  {name}
                </div>
                <svg width="80" height="24" aria-hidden="true" opacity={s.opacity / 100}>
                  {showStroke || f.type === 'lollipop' ? (
                    <path
                      d="M2 12H78"
                      strokeWidth={s.width}
                      stroke={s.color}
                      strokeDasharray={dashes[s.dash] || undefined}
                    />
                  ) : !mode.markers ? (
                    <rect y="8" width="68" height="8" rx="3" fill={s.color} />
                  ) : null}
                  {mode.markers && (
                    <Marker
                      x={40}
                      y={12}
                      style={{ ...s, size: Math.min(s.size, 8) }}
                      required={!['line', 'area'].includes(f.type)}
                    />
                  )}
                </svg>
              </div>
            </div>
            {['line', 'area'].includes(f.type) && option('curve', t('Curve', '连线'), curve)}
            {showStroke && option('dash', t('Stroke', '线型'), stroke)}
            {mode.markers && option('marker', t('Marker', '标记'), markers)}
            {mode.markers && (
              <button
                aria-pressed={s.solid}
                onClick={() => edit({ solid: !s.solid })}
                aria-label={name + ' · ' + t('Filled marker', '实心标记')}
                className="flex min-h-9 items-center justify-center gap-1 rounded-lg border border-line text-xs"
              >
                <svg width="24" height="24">
                  <Marker x={12} y={12} style={{ ...s, size: 7 }} required />
                </svg>
                {s.solid ? t('Filled', '实心') : t('Open', '空心')}
              </button>
            )}
            {(showStroke || f.type === 'lollipop') && slider('width', t('Width', '线宽'), 1, 8)}
            {mode.markers && slider('size', t('Size', '点径'), 2, 12)}
            {slider('opacity', t('Opacity', '不透明度'), 10, 100)}
            {fit && (
              <p className="col-span-full font-mono">
                {model
                  ? 'y = ' +
                    formatTick(model.slope) +
                    'x ' +
                    (model.intercept < 0 ? '−' : '+') +
                    ' ' +
                    formatTick(Math.abs(model.intercept)) +
                    '    R² = ' +
                    (model.r2 === null ? '—' : formatTick(model.r2))
                  : t(
                      'Fit requires at least two distinct X values.',
                      '拟合至少需要两个不同的 X 值。',
                    )}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
