import { useMemo, useRef, useState } from 'react';
import { Guide } from '../components/common/Guide';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import {
  DownloadIcon,
  RotateCcwIcon,
  RotateCwIcon,
  InfoIcon,
  SlidersIcon,
  ArrowRightIcon,
  ImageIcon,
  ChevronDownIcon,
} from '../components/icons';
import { ProjectActions } from '../components/chart/ProjectActions';
import { ChartPlot } from '../components/chart/ChartPlot';
import { ChartIcon } from '../components/chart/ChartIcons';
import { ChartGuide, KindPicker } from '../components/chart/ChartGuide';
import { PreviewHelp } from '../components/chart/PreviewHelp';
import { ChartSettings } from '../components/chart/ChartSettings';
import { Palettes, SeriesSettings } from '../components/chart/SeriesSettings';
import { chartBlob } from '../lib/canvasExport';
import { changeKind, chartName, purpose } from '../lib/chartGuide';
import { plotLayout, prepareFigure, sample, type Figure } from '../lib/chartFigure';
import { t } from '../lib/i18n';
import { triggerDownload } from '../lib/utils';
import { usePageMeta } from '../hooks/useSiteMeta';
import { getRouteMeta, getToolByPath } from '../lib/tools';
import '../components/chart/studio.css';

const zoomLevels = [100, 125, 150, 200, 300];

export default function ChartPage() {
  const tool = getToolByPath('/chart')!;
  const meta = getRouteMeta('/chart')!;
  usePageMeta(t(...meta.title), t(...meta.description));
  const [history, save] = useState(() => ({
    past: [] as Figure[],
    current: sample(0),
    future: [] as Figure[],
  }));
  const { past, current: f, future } = history;
  const dragging = useRef(false);
  const moved = useRef(false);
  function set(patch: Partial<Figure>) {
    // All complete figures (project restore or example) start in the same view.
    if ('notes' in patch && 'type' in patch && 'input' in patch) {
      setView(0);
      select(0);
      enlarge(0);
      expand(false);
    }
    if (!Object.keys(patch).length) return;
    const coalesce = dragging.current && moved.current;
    moved.current = true;
    save((h) => ({
      past: coalesce ? h.past : [...h.past.slice(-39), h.current],
      current: { ...h.current, ...patch },
      future: [],
    }));
  }
  const [view, setView] = useState(0);
  const [index, select] = useState(0);
  const [zoom, enlarge] = useState(0);
  const [guide, showGuide] = useState(false);
  const [expanded, expand] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(2);
  const ref = useRef<SVGSVGElement>(null);
  const toast = useToast();
  const result = useMemo(() => prepareFigure(f), [f]);
  const d = typeof result === 'string' ? null : result;
  const height = d ? plotLayout(f, d.names.length).height : 0;
  function jump(id: string, tab?: number) {
    if (tab !== undefined) setView(tab);
    requestAnimationFrame(() => {
      const section = document.getElementById(id);
      const target = tab === 0 ? section?.querySelector('textarea') : section;
      target?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
  }
  async function download(png: boolean) {
    if (!ref.current) return;
    setBusy(true);
    try {
      triggerDownload(await chartBlob(ref.current, png, scale), png ? 'chart.png' : 'chart.svg');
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
  return (
    <div className="container-page tool-page plot-studio">
      <div
        className="plot-grid"
        onPointerDownCapture={(event) => {
          dragging.current =
            event.target instanceof HTMLInputElement && event.target.type === 'range';
          moved.current = false;
        }}
        onPointerUpCapture={() => {
          dragging.current = false;
        }}
        onPointerCancelCapture={() => {
          dragging.current = false;
        }}
      >
        <div className="plot-head flex flex-wrap items-center justify-between gap-2">
          <div className="plot-brand">
            <h1 className="tool-title mb-0">{t(...tool.title)}</h1>
            <Button
              variant="ghost"
              size="sm"
              className="guide-button"
              onClick={() => showGuide(true)}
              icon={<InfoIcon size={16} />}
            >
              {t('Chart guide', '选图指南')}
            </Button>
          </div>
          <div className="plot-history">
            <Button
              variant="ghost"
              size="sm"
              title={t('Undo', '撤销')}
              disabled={!past.length}
              icon={<RotateCcwIcon size={16} />}
              aria-label={t('Undo', '撤销')}
              onClick={() =>
                save({ past: past.slice(0, -1), current: past.at(-1)!, future: [f, ...future] })
              }
            >
              <span className="hidden sm:inline">{t('Undo', '撤销')}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title={t('Redo', '重做')}
              disabled={!future.length}
              icon={<RotateCwIcon size={16} />}
              aria-label={t('Redo', '重做')}
              onClick={() =>
                save({ past: [...past, f], current: future[0], future: future.slice(1) })
              }
            >
              <span className="hidden sm:inline">{t('Redo', '重做')}</span>
            </Button>
          </div>
        </div>
        <div className={'kind-library' + (expanded ? ' is-expanded' : '')}>
          <button
            className="kind-disclosure"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            <ChartIcon type={f.type} />
            <strong>{chartName(f.type)}</strong>
            <span className="ml-auto">
              {expanded ? t('Collapse', '收起') : t('Change chart', '更换图表')}
            </span>
            <ChevronDownIcon size={16} />
          </button>
          <KindPicker
            value={f.type}
            select={(type) => {
              if (type !== f.type) set(changeKind(f, type));
              expand(false);
            }}
          />
        </div>
        {guide && (
          <ChartGuide
            f={f}
            close={() => showGuide(false)}
            set={(patch) => {
              set(patch);
              setView(0);
              enlarge(0);
              expand(false);
            }}
          />
        )}
        <ChartSettings
          f={f}
          set={set}
          {...{ view, setView, index, select }}
          preview={() => jump('plot-preview')}
        />
        <section
          className="plot-preview"
          id="plot-preview"
          tabIndex={-1}
          aria-label={t('Preview', '实时预览')}
        >
          <div className="preview-header">
            <div className="preview-title">
              <h2>
                <span className={'preview-dot' + (d ? '' : ' inactive')} />
                {t('Live preview', '实时预览')}
              </h2>
              <span className="preview-kind">{chartName(f.type)}</span>
            </div>
            <div className="zoom-controls">
              <button
                aria-label={t('Zoom out', '缩小预览')}
                disabled={!d || zoom === 0}
                onClick={() => enlarge(zoom - 1)}
              >
                −
              </button>
              <button
                aria-label={t('Fit preview', '适应窗口')}
                title={t('Fit preview', '适应窗口')}
                disabled={!d}
                onClick={() => enlarge(0)}
              >
                {zoom ? zoomLevels[zoom] + '%' : t('Fit', '适应')}
              </button>
              <button
                aria-label={t('Enlarge', '放大预览')}
                disabled={!d || zoom === zoomLevels.length - 1}
                onClick={() => enlarge(zoom + 1)}
              >
                +
              </button>
            </div>
          </div>
          <div className="plot-stage">
            {d ? (
              <div
                className={'plot-sheet' + (f.transparent ? ' clear' : '')}
                style={{
                  width: `min(${zoomLevels[zoom]}%, calc((var(--plot-stage-height, 2000px) - 48px) * ${(840 * zoomLevels[zoom]) / (height * 100)}))`,
                }}
              >
                <ChartPlot
                  ref={ref}
                  f={f}
                  d={d}
                  selectedNote={view === 3 ? Math.min(index, f.notes.length - 1) : undefined}
                  onNote={(i, patch) => {
                    select(i);
                    setView(3);
                    const previous = f.notes[i];
                    if (previous.x !== patch.x || previous.y !== patch.y)
                      set({ notes: f.notes.map((n, j) => (i === j ? { ...n, ...patch } : n)) });
                  }}
                />
              </div>
            ) : (
              <PreviewHelp
                f={f}
                set={set}
                message={typeof result === 'string' ? result : ''}
                edit={(tab) => jump('plot-controls', tab)}
              />
            )}
          </div>
          {d && (
            <div className="preview-caption">
              <span title={t('PNG export dimensions', 'PNG 导出尺寸')}>
                <ImageIcon size={15} /> PNG · {840 * scale} × {height * scale} px{' '}
                {f.transparent ? t('· Transparent', '· 透明') : ''}
              </span>
              <button className="ml-auto" onClick={() => jump('plot-fonts', 2)}>
                <b aria-hidden="true" className="font-serif text-base">
                  Aa
                </b>
                {t('Fonts', '字体')}
              </button>
              {f.type !== 'heat' && (
                <button onClick={() => jump('plot-series')}>
                  <SlidersIcon size={15} />
                  {t('Series styles', '系列样式')}
                  <ArrowRightIcon size={13} />
                </button>
              )}
            </div>
          )}
          {f.type !== 'heat' && <Palettes f={f} set={set} />}
        </section>
        <div className="plot-export" id="plot-export" tabIndex={-1}>
          <ProjectActions f={f} set={set} />
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || !d}
            onClick={() => download(false)}
          >
            {t('Export SVG', '导出 SVG')}
          </Button>
          <div className="flex items-center overflow-hidden rounded-full bg-ink text-paper">
            <Button
              size="sm"
              loading={busy}
              disabled={!d}
              icon={<DownloadIcon size={15} />}
              onClick={() => download(true)}
            >
              {t('Export PNG · ', '导出 PNG · ') + scale + '×'}
            </Button>
            <label className="relative grid size-9 place-items-center border-l border-paper/30 focus-within:-outline-offset-4 focus-within:outline-2">
              <ChevronDownIcon size={16} />
              <select
                aria-label={t('PNG scale', 'PNG 倍率')}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                value={scale}
                onChange={(e) => setScale(+e.target.value)}
              >
                {[1, 2, 3, 4].map((v) => (
                  <option className="text-sm" key={v} value={v}>
                    {v}× · {840 * v} × {(height || f.height) * v} px
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {d && f.type !== 'heat' && (
          <SeriesSettings f={f} d={d} set={set} preview={() => jump('plot-preview')} />
        )}
      </div>
      <Guide title={t('Quick start and export tips', '快速上手与导出建议')}>
        <div className="quick-steps">
          <div>
            <h3>{t('Choose your chart', '选择图表')}</h3>
            <p>
              {chartName(f.type)} · {purpose(f.type)}
            </p>
            <button onClick={() => showGuide(true)}>
              {t('Compare chart types', '对照选图')} <ArrowRightIcon size={14} />
            </button>
          </div>
          <div>
            <h3>{t('Bring your data', '替换示例数据')}</h3>
            <p>
              {t(
                'Paste spreadsheet cells with headers, or drop UTF-8 CSV / TSV onto the data editor. Up to 500 rows and 8 numeric columns.',
                '粘贴带表头的表格，或将 UTF-8 CSV / TSV 拖入输入框。最多 500 行、8 列数值。',
              )}
            </p>
            <button onClick={() => jump('plot-controls', 0)}>
              {t('Go to data', '前往数据')} <ArrowRightIcon size={14} />
            </button>
          </div>
          <div>
            <h3>{t('Polish the figure', '调整细节')}</h3>
            <p>
              {t(
                'Set type size and transparency under Style. Drag annotations on the canvas. Check long labels for truncation.',
                '在「外观」调整字号和背景，添加标注后可直接拖动。导出前检查长标签是否缩略。',
              )}
            </p>
            <button onClick={() => jump('plot-controls', 2)}>
              {t('Edit style', '调整外观')} <ArrowRightIcon size={14} />
            </button>
          </div>
          <div>
            <h3>{t('Save or export', '保存与导出')}</h3>
            <p>
              {t(
                'Save a JSON project to keep editing. Choose SVG for vector artwork or PNG for slides. Use the arrow to set resolution.',
                '保存 JSON 工程可继续编辑。矢量图选 SVG，演示文稿可选 PNG，点箭头调整分辨率。',
              )}
            </p>
            <button onClick={() => jump('plot-export')}>
              {t('Find export controls', '前往导出')} <ArrowRightIcon size={14} />
            </button>
          </div>
        </div>
      </Guide>
    </div>
  );
}
