import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useImportRequest } from './useImportRequest';
import { ChartTable } from './ChartTable';
import { dataFormat, guideSample } from '../../lib/chartGuide';
import { validateChart, readCells, type ChartData } from '../../lib/chart';
import {
  changeInput,
  changePairing,
  valueNames,
  examples,
  features,
  sample,
  type Annotation,
  type Figure,
  type UpdateFigure,
} from '../../lib/chartFigure';
import { symbols } from '../../lib/chartSymbols';
import { t } from '../../lib/i18n';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import {
  PlusIcon,
  TrashIcon,
  UploadIcon,
  GridIcon,
  ArrowRightIcon,
  CheckIcon,
  InfoIcon,
  SlidersIcon,
  LayersIcon,
  AlertIcon,
  ChevronDownIcon,
} from '../icons';

interface Props {
  f: Figure;
  set: UpdateFigure;
}
function Select({
  label,
  value,
  items,
  change,
}: {
  label: string;
  value: number;
  items: string[];
  change: (v: number) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(+e.target.value)}>
        {items.map((text, i) => (
          <option key={i} value={i}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
function Range({
  label,
  value,
  min,
  max,
  step = 1,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (v: number) => void;
}) {
  return (
    <label>
      <span className="flex justify-between gap-1">
        {label}
        <span className="font-mono text-accent">{+value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}
function Toggle({
  label,
  checked,
  change,
}: {
  label: string;
  checked: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  );
}
function DataSettings({ f, set }: { f: Figure; set: UpdateFigure }) {
  const [table, openTable] = useState(false);
  const [dragging, drag] = useState(false);
  const gutter = useRef<HTMLDivElement>(null);
  const source =
    examples().some((s) => s.input === f.input) || guideSample(f.type).input === f.input;
  const lineCount = Math.min(502, f.input.split('\n', 502).length);
  const file = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const mode = features(f.type);
  const parsed = useMemo(() => validateChart(f.input), [f.input]);
  const data = 'rows' in parsed ? parsed : null;
  // A half-typed number can make the text invalid for several keystrokes.
  const lastData = useRef(data);
  const startRead = useImportRequest(f);
  useLayoutEffect(() => {
    if (data || !f.input.trim()) lastData.current = data;
  }, [data, f.input]);
  const problem = 'problem' in parsed ? parsed : null;
  const canEdit =
    !f.input.trim() ||
    !!data ||
    (problem &&
      problem.row >= 0 &&
      readCells(f.input).data.every(
        (row, _, table) => row.length === table[0].length && row.length >= 2 && row.length <= 9,
      ));
  function edit(input: string) {
    if (input !== f.input) set(changeInput(f, input, lastData.current));
  }
  async function upload(source: File) {
    const isCurrent = startRead();
    if (source.size > 2e6) {
      toast.push(t('Choose a text file under 2 MB.', '请选择小于 2 MB 的文本文件。'), 'error');
      return;
    }
    try {
      const input = await source.text();
      if (isCurrent()) edit(input);
    } catch {
      if (!isCurrent()) return;
      toast.push(
        t('Unable to open file. Paste the data instead.', '无法读取文件，请粘贴数据。'),
        'error',
      );
    }
  }
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2>{t('Data source', '数据源')}</h2>
          {source && <span className="plot-badge">{t('Sample', '示例')}</span>}
        </div>
        <label className="example-select">
          {t('Load example', '载入示例')}
          <ChevronDownIcon size={14} />
          <select
            value=""
            aria-label={t('Load example', '载入示例')}
            onChange={(e) => set(sample(+e.target.value))}
          >
            <option disabled value="">
              {t('Load example', '载入示例')}
            </option>
            {examples().map((ex, i) => (
              <option key={i} value={i}>
                {ex.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="source-hint">
        <InfoIcon size={16} />
        <p>{dataFormat(f)}</p>
      </div>
      <div className={'data-editor' + (dragging ? ' dragging' : '')}>
        <div className="editor-header">
          <span className="font-mono">CSV / TSV</span>
          <Button
            size="sm"
            variant="ghost"
            icon={<GridIcon size={14} />}
            disabled={!canEdit}
            onClick={() => openTable(true)}
          >
            {t('Edit table', '编辑表格')}
          </Button>
          {table && (
            <ChartTable
              input={f.input}
              close={() => openTable(false)}
              apply={(input) => {
                edit(input);
                openTable(false);
              }}
            />
          )}
          <input
            type="file"
            accept=".csv,.tsv,.txt"
            ref={file}
            hidden
            onChange={(e) => {
              const data = e.target.files?.[0];
              if (data) void upload(data);
              e.target.value = '';
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<UploadIcon size={14} />}
            onClick={() => file.current?.click()}
          >
            {t('Import', '导入')}
          </Button>
        </div>
        <div className="editor-body">
          <div ref={gutter} aria-hidden="true" className="data-lines">
            {Array.from({ length: lineCount }, (_, i) => (
              <span key={i} className={problem?.row === i ? 'invalid-line' : ''}>
                {i + 1}
              </span>
            ))}
          </div>
          <textarea
            onScroll={(e) => {
              if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
            }}
            aria-label={t('Spreadsheet data · CSV / TSV', '表格数据 · CSV / TSV')}
            aria-invalid={!!f.input.trim() && !data}
            spellCheck={false}
            wrap="off"
            value={f.input}
            onChange={(e) => edit(e.target.value)}
            placeholder={t('Paste cells or drop a file here', '粘贴表格或拖入文件')}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                drag(true);
              }
            }}
            onDragLeave={() => drag(false)}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text/plain');
              if (source && /[\r\n]/.test(text) && /[\t,;]/.test(text)) {
                e.preventDefault();
                edit(text);
              }
            }}
            onDrop={(e) => {
              drag(false);
              if (e.dataTransfer.files[0]) {
                e.preventDefault();
                void upload(e.dataTransfer.files[0]);
              }
            }}
          />
        </div>
        <div className="editor-status">
          <span aria-live="polite" className="flex items-center gap-1.5">
            {data ? (
              <CheckIcon className="text-accent" size={15} />
            ) : f.input.trim() ? (
              <AlertIcon size={15} />
            ) : null}
            {data
              ? data.rows.length +
                t(' rows × ', ' 行 × ') +
                (data.names.length + 1) +
                t(' columns', ' 列')
              : f.input.trim()
                ? t('Check format', '检查格式')
                : t('Waiting for data', '等待数据')}
          </span>
          <Button size="sm" variant="ghost" onClick={() => edit('')}>
            {t('Clear', '清空')}
          </Button>
        </div>
      </div>
      {f.input.trim() && problem && <p className="sample-hint editor-problem">{problem.problem}</p>}
      {source && (
        <p className="sample-hint">
          {t(
            'Paste a table to replace this sample. Undo restores it.',
            '粘贴整张表即可替换示例，可撤销恢复。',
          )}
        </p>
      )}
      <TypeSettings f={f} set={set} data={data} />
      <hr />
      <label>
        {t('Chart title', '图表标题')}
        <input
          value={f.heading}
          placeholder={t('Optional', '选填')}
          onChange={(e) => set({ heading: e.target.value })}
        />
      </label>
      {!mode.circular && (
        <div className="pair">
          <label>
            {t('X axis title', 'X 轴标题')}
            <input value={f.xTitle} onChange={(e) => set({ xTitle: e.target.value })} />
          </label>
          <label>
            {t('Y axis title', 'Y 轴标题')}
            <input value={f.yTitle} onChange={(e) => set({ yTitle: e.target.value })} />
          </label>
        </div>
      )}
    </>
  );
}
function TypeSettings({ f, set, data }: Props & { data: ChartData | null }) {
  const { type } = f,
    mode = features(type);
  return (
    <>
      {!mode.errors && (!!f.pairedError || (data && data.names.length % 2 === 0)) && (
        <Toggle
          label={t('Value/error pairs · plot values only', '按数值和误差配对，跳过误差列')}
          checked={!!f.pairedError}
          change={(checked) => set(changePairing(f, checked ? 1 : 0))}
        />
      )}
      {mode.circular && data && (
        <Select
          label={t('Value column', '数值列')}
          value={f.column}
          items={valueNames(data, f.pairedError)}
          change={(column) => set({ column })}
        />
      )}
      {type === 'donut' && (
        <Range
          label={t('Inner radius (%)', '内径占比 (%)')}
          min={15}
          max={80}
          value={f.hole}
          change={(hole) => set({ hole })}
        />
      )}
      {type === 'mean' && (
        <Select
          label={t('Error measure', '误差度量')}
          value={f.error}
          change={(error) => set({ error })}
          items={[t('Sample SD', '样本标准差 SD'), t('Standard error (SEM)', '标准误 SEM')]}
        />
      )}
      {mode.errors && (
        <Select
          label={t('Uncertainty', '误差表示')}
          value={type === 'line' ? f.pairedError : Math.min(1, f.pairedError)}
          change={(pairedError) => set(changePairing(f, pairedError))}
          items={[
            t('None', '无'),
            t('Error bars · ± column', '误差棒 · ± 列'),
            ...(type === 'line' ? [t('Band · ± column', '误差带 · ± 列')] : []),
          ]}
        />
      )}
      {type === 'scatter' && !f.logY && f.xMode !== 3 && f.xMode !== 1 && (
        <Toggle
          label={t('Linear regression (OLS)', '线性拟合 (OLS)')}
          checked={f.trend}
          change={(trend) => set({ trend })}
        />
      )}
      {type === 'hist' && (
        <Range
          label={t('Bins', '分箱数')}
          min={2}
          max={60}
          value={f.bins}
          change={(bins) => set({ bins })}
        />
      )}
      {type === 'violin' && (
        <Range
          label={t('Bandwidth multiplier', '带宽倍数')}
          min={0.25}
          max={2}
          step={0.05}
          value={f.smoothing}
          change={(smoothing) => set({ smoothing })}
        />
      )}
      {['mean', 'violin', 'box'].includes(type) && (
        <Toggle
          label={t('Show individual observations', '叠加原始样本')}
          checked={f.raw}
          change={(raw) => set({ raw })}
        />
      )}
      {mode.heat && (
        <Select
          label={t('Color scale', '连续色阶')}
          value={f.heatScale}
          change={(heatScale) => set({ heatScale })}
          items={[
            t('Ocean', '海蓝'),
            t('Diverging · centered on zero', '红蓝 · 零值居中'),
            'Viridis',
            t('Grayscale', '灰阶'),
          ]}
        />
      )}
    </>
  );
}
function Axes({ f, set }: Props) {
  const mode = features(f.type);
  if (!mode.cartesian)
    return (
      <p>
        {t(
          'This chart uses its own scale. See Data for its options.',
          '此图表使用独立的比例设置，请前往「数据」调整。',
        )}
      </p>
    );
  return (
    <>
      <div className="flex items-center justify-between gap-1">
        <h2>{t('Scale and range', '刻度与范围')}</h2>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            set({ xMode: 0, xLower: '', xUpper: '', lower: '', upper: '', logY: false })
          }
        >
          {t('Auto range', '自动范围')}
        </Button>
      </div>
      <p>
        {t(
          'Leave bounds blank for automatic scaling. Log scales require positive values.',
          '上下限留空可自动计算范围。对数轴仅支持正值。',
        )}
      </p>
      {mode.xy && (
        <Select
          label={t('X scale', 'X 轴类型')}
          value={f.xMode}
          change={(xMode) => set({ xMode })}
          items={[
            t('Automatic', '自动'),
            t('Categories', '分类'),
            t('Linear', '线性数值'),
            t('Logarithmic (10)', '以 10 为底的对数'),
          ]}
        />
      )}
      {((mode.xy && f.xMode !== 1) || f.type === 'hist' || f.type === 'ecdf') && (
        <div className="pair">
          {(['xLower', 'xUpper'] as const).map((k, i) => (
            <label key={k}>
              {i ? t('X maximum', 'X 轴上限') : t('X minimum', 'X 轴下限')}
              <input
                placeholder={t('Auto', '自动')}
                value={f[k]}
                onChange={(e) => set({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      {mode.log && (
        <Toggle
          label={t('Logarithmic Y (base 10)', 'Y 轴对数刻度 (底数 10)')}
          checked={f.logY}
          change={(logY) => set({ logY })}
        />
      )}
      <div className="pair">
        {(['lower', 'upper'] as const).map((k, i) => (
          <label key={k}>
            {i ? t('Y maximum', 'Y 轴上限') : t('Y minimum', 'Y 轴下限')}
            <input
              placeholder={t('Auto', '自动')}
              value={f[k]}
              onChange={(e) => set({ [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <Range
        label={t('Target intervals', '目标刻度间隔数')}
        value={f.ticks}
        min={3}
        max={10}
        change={(ticks) => set({ ticks })}
      />
      <Toggle
        label={t('Rotate X tick labels', '倾斜 X 轴刻度标签')}
        checked={f.tilt}
        change={(tilt) => set({ tilt })}
      />
      <Select
        label={t('Grid', '网格线')}
        value={f.grid}
        change={(grid) => set({ grid })}
        items={[
          t('None', '无'),
          t('Horizontal', '水平'),
          t('Both', '双向'),
          t('Dashed', '水平虚线'),
        ]}
      />
      <Select
        label={t('Axis lines', '轴线')}
        value={f.frame}
        change={(frame) => set({ frame })}
        items={[t('None', '无'), t('Left and bottom', '左侧与底部'), t('Box', '完整边框')]}
      />
      <hr />
      <h2>{t('Reference line', '参考线')}</h2>
      <div className="pair">
        <label>
          {t('Y value', 'Y 值')}
          <input
            placeholder={t('Off', '关闭')}
            value={f.reference}
            onChange={(e) => set({ reference: e.target.value })}
          />
        </label>
        <label>
          {t('Label', '标签')}
          <input
            value={f.referenceLabel}
            onChange={(e) => set({ referenceLabel: e.target.value })}
          />
        </label>
      </div>
    </>
  );
}
function Appearance({ f, set }: Props) {
  const mode = features(f.type);
  const heights = [440, 520, 630, 840];
  return (
    <>
      <h2>{t('Canvas and text', '画布与文字')}</h2>
      <p>
        {t(
          'Choose the aspect ratio here. PNG scale changes resolution without changing the layout.',
          '在这里调整画布比例。导出时可单独提高 PNG 倍率，版式保持不变。',
        )}
      </p>
      <Select
        label={t('Panel size (px)', '单图尺寸 (px)')}
        value={heights.indexOf(f.height)}
        items={heights.map((h) => '840 × ' + h)}
        change={(i) => set({ height: heights[i] })}
      />
      <div className="pair">
        <Select
          label={t('Typeface', '字体')}
          value={f.font}
          items={['Arial', 'Georgia', 'Times New Roman', 'Monospace']}
          change={(font) => set({ font })}
        />
        <label>
          {t('Panel letter', '子图编号')}
          <input
            value={f.panel}
            maxLength={4}
            placeholder="a"
            onChange={(e) => set({ panel: e.target.value })}
          />
        </label>
      </div>
      <Range
        label={t('Font size (px)', '字号 (px)')}
        min={12}
        max={22}
        value={f.fontSize}
        change={(fontSize) => set({ fontSize })}
      />
      {!mode.heat && !mode.grouped && (
        <Select
          label={t('Legend', '图例')}
          value={f.legend}
          change={(legend) => set({ legend })}
          items={[t('Top', '顶部'), t('Bottom', '底部'), t('Hidden', '隐藏')]}
        />
      )}
      {mode.xy && (
        <Toggle
          label={t('Split by series · shared axes', '按系列分面 · 共享坐标范围')}
          checked={f.facets}
          change={(facets) => set({ facets })}
        />
      )}
      {['bar', 'stacked', 'box', 'violin', 'lollipop', 'strip', 'mean'].includes(f.type) && (
        <Range
          label={t('Group width (%)', '组宽 (%)')}
          value={f.bars}
          min={20}
          max={100}
          change={(bars) => set({ bars })}
        />
      )}
      {(['area', 'box', 'violin', 'hist'].includes(f.type) ||
        (f.type === 'line' && f.pairedError === 2)) && (
        <Range
          label={t('Fill opacity (%)', '填充不透明度 (%)')}
          value={f.fill}
          min={5}
          max={100}
          change={(fill) => set({ fill })}
        />
      )}
      {!mode.grouped && !['hist', 'ecdf'].includes(f.type) && (
        <Toggle
          label={t('Show values', '显示数值')}
          checked={f.labels}
          change={(labels) => set({ labels })}
        />
      )}
      <Toggle
        label={t('Transparent background', '透明背景')}
        checked={f.transparent}
        change={(transparent) => set({ transparent })}
      />
    </>
  );
}

type NoteSelection = { index: number; select: (i: number) => void };
function Notes({ f, set, index, select }: Props & NoteSelection) {
  const i = Math.min(index, f.notes.length - 1);
  const current = f.notes[i];
  function add(icon: string) {
    select(f.notes.length);
    set({
      notes: [
        ...f.notes,
        {
          icon,
          text: icon ? '' : t('Label', '标注'),
          x: 24 + (f.notes.length % 4) * 9,
          y: 25 + (f.notes.length % 5) * 9,
          color: '#213d50',
          size: icon ? 44 : 22,
          rotation: 0,
        },
      ],
    });
  }
  function edit(patch: Partial<Annotation>) {
    set({ notes: f.notes.map((n, k) => (k === i ? { ...n, ...patch } : n)) });
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2>{t('Symbols', '科研图标')}</h2>
        <Button variant="secondary" size="sm" icon={<PlusIcon size={15} />} onClick={() => add('')}>
          {t('Text', '文字')}
        </Button>
      </div>
      <div className="symbol-picker">
        {symbols.map(([en, zh, path], k) => (
          <div key={en}>
            <button
              aria-pressed={current?.icon === String(k)}
              className="grid min-h-10 w-full place-items-center rounded-lg border border-line hover:border-accent hover:bg-accent-soft aria-pressed:border-accent aria-pressed:bg-accent-soft"
              title={t(en, zh)}
              aria-label={t(en, zh)}
              onClick={() => add(String(k))}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={path} />
              </svg>
            </button>
            <span>{t(en, zh)}</span>
          </div>
        ))}
      </div>
      <p>
        {t(
          'Drag directly on the figure. The dashed selection outline stays out of exports.',
          '添加后可在图中拖动。虚线框表示当前选中，导出时自动隐藏。',
        )}
      </p>
      {current && (
        <>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Select
                label={t('Edit annotation', '编辑标注')}
                value={i}
                items={f.notes.map(
                  (n, j) =>
                    j + 1 + ' · ' + (n.icon ? t(symbols[+n.icon][0], symbols[+n.icon][1]) : n.text),
                )}
                change={select}
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('Delete annotation', '删除标注')}
              icon={<TrashIcon size={18} />}
              onClick={() => set({ notes: f.notes.filter((_, k) => i !== k) })}
            />
          </div>
          <div className="flex items-end gap-2">
            <label className="flex-1">
              {t('Text', '文字')}
              <input value={current.text} onChange={(e) => edit({ text: e.target.value })} />
            </label>
            <input
              aria-label={t('Annotation color', '标注颜色')}
              type="color"
              value={current.color}
              onChange={(e) => edit({ color: e.target.value })}
            />
          </div>
          <div className="pair">
            <Range
              label={t('Size', '大小')}
              min={10}
              max={140}
              value={current.size}
              change={(size) => edit({ size })}
            />
            <Range
              label={t('Angle (°)', '角度 (°)')}
              min={-180}
              max={180}
              value={current.rotation}
              change={(rotation) => edit({ rotation })}
            />
          </div>
          <div className="pair">
            <Range
              label="X (%)"
              min={0}
              max={100}
              step={0.1}
              value={current.x}
              change={(x) => edit({ x })}
            />
            <Range
              label="Y (%)"
              min={0}
              max={100}
              step={0.1}
              value={current.y}
              change={(y) => edit({ y })}
            />
          </div>
        </>
      )}
    </>
  );
}

export function ChartSettings({
  f,
  set,
  view,
  setView,
  preview,
  index,
  select,
}: Props & NoteSelection & { view: number; setView: (v: number) => void; preview: () => void }) {
  const View = [DataSettings, Axes, Appearance, Notes][view];
  return (
    <section id="plot-controls" tabIndex={-1} className="plot-settings">
      <div role="group" aria-label={t('Controls', '绘图设置')} className="plot-tabs">
        {[t('Data', '数据'), t('Axes', '坐标'), t('Style', '外观'), t('Notes', '标注')].map(
          (title, i) => {
            const Icon = [GridIcon, AxesIcon, SlidersIcon, LayersIcon][i];
            return (
              <button key={i} aria-pressed={i === view} onClick={() => setView(i)}>
                <Icon size={17} />
                {title}
              </button>
            );
          },
        )}
      </div>
      <View f={f} set={set} index={index} select={select} />
      <Button size="sm" variant="secondary" className="lg:hidden" onClick={preview}>
        {t('View figure', '查看图表')}
        <ArrowRightIcon className="-rotate-90" size={14} />
      </Button>
    </section>
  );
}

function AxesIcon({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <path d="M3 2v15h15M3 6h2m-2 5h2m3 6v-2m5 2v-2M7 12l3-4 3 1 4-6" />
    </svg>
  );
}
