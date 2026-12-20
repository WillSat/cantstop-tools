import { useMemo, useRef, useState } from 'react';
import { Choices, field, label, panel, ToolPage } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { ChartPlot } from '../components/chart/ChartPlot';
import { chartBlob } from '../lib/canvasExport';
import { palettes, parseChart, type ChartType, type SeriesStyle } from '../lib/chart';
import { t } from '../lib/i18n';
import { triggerDownload } from '../lib/utils';

export default function ChartPage() {
  const sample = t(
    'Month,North,South,West\nJan,18,26,12\nFeb,32,22,18\nMar,28,34,24\nApr,46,30,21\nMay,40,38,32\nJun,56,44,30',
    '月份,华北,华南,西部\n1 月,18,26,12\n2 月,32,22,18\n3 月,28,34,24\n4 月,46,30,21\n5 月,40,38,32\n6 月,56,44,30',
  );
  const [input, setInput] = useState(sample);
  const [heading, setHeading] = useState('');
  const [type, setType] = useState<ChartType>('line');
  const [palette, setPalette] = useState(0);
  const [column, setColumn] = useState(0);
  const [edits, setEdits] = useState<Record<string, Partial<SeriesStyle>>>({});
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const toast = useToast();
  const parsed = useMemo(() => parseChart(input), [input]);
  const data = typeof parsed === 'string' ? null : parsed;
  const pie = type === 'pie';
  const series = data ? (pie ? data.labels : data.names) : [];
  const key = (i: number) => (pie ? 'slice' : 'series') + i;
  const styles = series.map((_, i) => ({
    color: palettes[palette][i],
    dash: i % 6,
    marker: (i % 4) + 1,
    curve: 0,
    ...edits[key(i)],
  }));
  const error =
    typeof parsed === 'string'
      ? parsed
      : pie &&
          (parsed.rows.length > 8 ||
            parsed.rows.some((row) => row[column] === null || row[column]! < 0) ||
            !parsed.rows.some((row) => Number(row[column]) > 0))
        ? t(
            'Pie charts need up to 8 nonnegative values and a positive total.',
            '饼图最多支持 8 行，数值需非负、无空缺且总和大于零。',
          )
        : '';
  function update(i: number, change: Partial<SeriesStyle>) {
    setEdits((old) => ({ ...old, [key(i)]: { ...old[key(i)], ...change } }));
  }
  async function download(png: boolean) {
    if (!ref.current) return;
    setBusy(true);
    try {
      triggerDownload(await chartBlob(ref.current, png), png ? 'chart.png' : 'chart.svg');
      toast.push(t('Download started', '已开始下载'), 'success');
    } catch {
      toast.push(
        t('Export failed. Try again or use SVG.', '导出失败，请重试或使用 SVG。'),
        'error',
      );
    } finally {
      setBusy(false);
    }
  }
  const paletteNames = [
    t('Studio', '经典'),
    t('Colorblind friendly', '色觉友好'),
    t('Lagoon', '湖蓝'),
    t('Sunset', '落日'),
    t('Grayscale', '灰阶'),
  ];
  const options = [
    ['curve', t('Curve', '连线'), [t('Straight', '直线'), t('Smooth', '平滑'), t('Step', '阶梯')]],
    [
      'dash',
      t('Stroke', '线型'),
      [
        t('Solid', '实线'),
        t('Dashed', '虚线'),
        t('Dotted', '点线'),
        t('Dash-dot', '点划线'),
        t('Long dash', '长虚线'),
        t('Dash-dot-dot', '双点划线'),
      ],
    ],
    [
      'marker',
      t('Marker', '标记'),
      [
        t('None', '无'),
        t('Circle', '圆形'),
        t('Square', '方形'),
        t('Triangle', '三角形'),
        t('Diamond', '菱形'),
      ],
    ],
  ] as const;
  return (
    <ToolPage
      guide={t(
        'Paste spreadsheet cells or CSV with a header. Use the first column for categories and up to eight more for series. Blank values leave gaps. Pie charts use one column. Changing palettes replaces custom colors and preserves line settings. Long labels are shortened in exports.',
        '粘贴带表头的表格或 CSV，首列为分类，其后最多 8 列数值，缺失处断线。饼图选取一列。切换配色会替换自定义颜色，保留线型设置。导出时较长的标签会缩略显示。',
      )}
    >
      <div className={panel + ' grid gap-5 lg:grid-cols-[270px_minmax(0,1fr)]'}>
        <div className="grid min-w-0 content-start gap-4">
          <label className={label}>
            {t('Chart title', '图表标题')}
            <input
              className={field}
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              placeholder={t('Optional', '选填')}
            />
          </label>
          <label className={label}>
            {t('Spreadsheet data · CSV / TSV', '表格数据 · CSV / TSV')}
            <textarea
              className={field + ' font-mono leading-relaxed'}
              rows={8}
              spellCheck={false}
              wrap="off"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setColumn(0);
              }}
            />
          </label>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setInput(sample);
                setColumn(0);
              }}
            >
              {t('Example', '载入示例')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setInput('');
                setColumn(0);
              }}
            >
              {t('Clear', '清空')}
            </Button>
          </div>
          {pie && data && (
            <label className={label}>
              {t('Value column', '数值列')}
              <select className={field} value={column} onChange={(e) => setColumn(+e.target.value)}>
                {data.names.map((n, j) => (
                  <option key={j} value={j}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Choices
              name={t('Chart type', '图表类型')}
              value={type}
              onChange={setType}
              items={[
                ['line', t('Line', '折线图')],
                ['bar', t('Bar', '柱状图')],
                ['pie', t('Pie', '饼图')],
              ]}
            />
            {!error && (
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={zoom}
                onClick={() => setZoom(!zoom)}
              >
                {zoom ? t('Fit preview', '适应窗口') : t('Enlarge', '放大预览')}
              </Button>
            )}
          </div>
          {error ? (
            <p role="alert" className="rounded-xl bg-sunken p-5 text-sm text-danger">
              {error}
            </p>
          ) : (
            data && (
              <div
                className={
                  'min-w-0 overflow-auto rounded-xl border border-line bg-white' +
                  (zoom ? ' [&>svg]:min-w-[840px]' : '')
                }
              >
                <ChartPlot
                  ref={ref}
                  data={data}
                  heading={heading}
                  type={type}
                  column={column}
                  styles={styles}
                />
              </div>
            )
          )}
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Palette', '配色方案')}>
            {palettes.map((colors, i) => (
              <button
                key={i}
                aria-pressed={i === palette}
                onClick={() => {
                  setPalette(i);
                  setEdits((old) =>
                    Object.fromEntries(
                      Object.entries(old).map(([k, { color: _color, ...rest }]) => [k, rest]),
                    ),
                  );
                }}
                className="grid justify-items-center gap-1 rounded-xl border border-line px-2 py-1.5 text-xs aria-pressed:border-accent aria-pressed:bg-accent-soft"
              >
                <span className="flex overflow-hidden rounded">
                  {colors.slice(0, 5).map((c) => (
                    <span key={c} className="size-3" style={{ background: c }} />
                  ))}
                </span>
                {paletteNames[i]}
              </button>
            ))}
          </div>
        </div>
        {!error && (
          <div className="grid min-w-0 gap-3 border-t border-line pt-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">
                {pie ? t('Slices', '扇区颜色') : t('Series', '系列样式')}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setEdits({})}>
                {t('Reset styles', '重置样式')}
              </Button>
            </div>
            {series.map((name, i) => (
              <div key={i} className="grid min-w-0 items-center gap-2 sm:grid-cols-[1fr_2fr]">
                <label className="flex min-w-0 items-center gap-3 text-sm">
                  <input
                    type="color"
                    className="size-10 shrink-0 cursor-pointer rounded-lg border border-line p-1"
                    value={styles[i].color}
                    onChange={(e) => update(i, { color: e.target.value })}
                  />
                  <span className="truncate" title={name}>
                    {name}
                  </span>
                </label>
                {type === 'line' && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {options.map(([prop, caption, items]) => (
                      <select
                        key={prop}
                        className={field + ' px-1'}
                        aria-label={name + ' · ' + caption}
                        value={styles[i][prop]}
                        onChange={(e) => update(i, { [prop]: +e.target.value })}
                      >
                        {items.map((v, k) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="mt-2 flex flex-wrap gap-2 sm:justify-end">
              <Button variant="secondary" disabled={busy} onClick={() => download(false)}>
                {t('Export SVG', '导出 SVG')}
              </Button>
              <Button loading={busy} onClick={() => download(true)}>
                {t('Export PNG · 2×', '导出 PNG · 2×')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </ToolPage>
  );
}
