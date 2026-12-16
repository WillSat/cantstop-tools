import type { BranchDirection } from '../../lib/mindmapTree';
import type { CSSProperties, Dispatch, SetStateAction } from 'react';
import type { ThemePreference } from '../../hooks/useTheme';
import { t } from '../../lib/i18n';
import { cn, formatBytes } from '../../lib/utils';
import {
  CANVAS_BACKGROUNDS,
  CANVAS_PATTERNS,
  MINDMAP_FONTS,
  type MindMapAppearance,
  type MindMapFileRecord,
  type MindMapNode,
} from '../../lib/mindmap';
import type { MindMapStorageBackendKind, MindMapStorageEstimate } from '../../lib/mindmapStorage';
import type { ViewMode } from './mindmapEditorChrome';

export type ZoomMode = 'transform' | 'css-zoom';

export interface MindMapSettingsPanelProps {
  file: MindMapFileRecord;
  nodes: MindMapNode[];
  appearance: MindMapAppearance;
  locked: boolean;
  direction: BranchDirection;
  onDirectionChange: (value: BranchDirection) => void;
  zoomMode: ZoomMode;
  theme: ThemePreference;
  viewMode: ViewMode;
  storage: {
    backend: MindMapStorageBackendKind | null;
    estimate?: MindMapStorageEstimate;
  };
  onClose: () => void;
  setAppearance: Dispatch<SetStateAction<MindMapAppearance>>;
  setZoomMode: (mode: ZoomMode) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onViewModeChange: (mode: ViewMode) => void;
}

function formatFileDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleDateString();
}

function patternPreview(pattern: string): CSSProperties {
  const line = 'rgb(var(--mm-ink) / 0.35)';
  if (pattern === 'dots') {
    return {
      backgroundImage: `radial-gradient(circle, ${line} 1px, transparent 1.2px)`,
      backgroundSize: '6px 6px',
    };
  }
  if (pattern === 'horizontal') {
    return {
      backgroundImage: `repeating-linear-gradient(0deg, ${line} 0 1px, transparent 1px 5px)`,
    };
  }
  if (pattern === 'diagonal') {
    return {
      backgroundImage: `repeating-linear-gradient(45deg, ${line} 0 1px, transparent 1px 5px)`,
    };
  }
  if (pattern === 'grid') {
    return {
      backgroundImage: `linear-gradient(0deg, ${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`,
      backgroundSize: '6px 6px',
    };
  }
  return {};
}

function storageSummary(storage: MindMapSettingsPanelProps['storage']): string {
  const backend =
    storage.backend === 'localstorage'
      ? t('Browser storage (limited)', '浏览器存储（有限）')
      : storage.backend === 'indexeddb'
        ? 'IndexedDB'
        : t('Not initialized', '未初始化');
  const usage = storage.estimate?.usage;
  const quota = storage.estimate?.quota;
  if (typeof usage === 'number' && usage > 0) {
    return typeof quota === 'number' && quota > 0
      ? `${backend} · ${formatBytes(usage)} / ${formatBytes(quota)}`
      : `${backend} · ${formatBytes(usage)}`;
  }
  return backend;
}

/**
 * Canvas settings and file information popover. Purely presentational so the
 * editor can keep its state and persistence logic in one place.
 */
export function MindMapSettingsPanel({
  file,
  nodes,
  appearance,
  locked,
  direction,
  onDirectionChange,
  zoomMode,
  theme,
  viewMode,
  storage,
  onClose,
  setAppearance,
  setZoomMode,
  onThemeChange,
  onViewModeChange,
}: MindMapSettingsPanelProps) {
  return (
    <div
      data-mm-settings
      role="dialog"
      aria-label={t('Canvas settings and file info', '画布设置与文件信息')}
      className="mm-glass pointer-events-auto absolute right-3 lg:left-3 lg:right-auto top-full z-40 mt-2 max-h-[calc(100dvh-96px)] w-[min(calc(100vw-24px),360px)] overflow-y-auto rounded-2xl border border-[rgb(var(--mm-glass-border)/var(--mm-glass-border-alpha))] bg-[rgb(var(--mm-glass-bg)/0.97)] p-4 shadow-float"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">{t('Canvas settings', '画布设置')}</p>
          <p className="mt-0.5 truncate text-xs text-[rgb(var(--mm-ink)/0.66)]">{file.name}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close', '关闭')}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--mm-ink)/0.66)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
        >
          ×
        </button>
      </div>

      {/* Mobile top bar stays compact; view and theme live here instead of
          wrapping into extra rows over the canvas. */}
      <div className="mt-4 grid min-[380px]:grid-cols-[1fr_1.18fr] gap-3 lg:hidden">
        <div>
          <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('View', '视图')}</p>
          <div
            role="group"
            aria-label={t('View mode', '视图模式')}
            className="mt-1.5 flex gap-1 rounded-xl border border-[rgb(var(--mm-glass-border)/0.12)] bg-[rgb(var(--mm-hover)/0.035)] p-1"
          >
            {(['canvas', 'outline'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => onViewModeChange(mode)}
                className={cn(
                  'h-9 min-w-0 flex-1 rounded-lg px-0.5 text-xs font-medium transition-colors',
                  viewMode === mode
                    ? 'bg-[rgb(var(--mm-glass-bg)/0.75)] text-[rgb(var(--mm-ink-strong))] shadow-sm'
                    : 'text-[rgb(var(--mm-ink)/0.58)] hover:text-[rgb(var(--mm-ink-strong))]',
                )}
              >
                {mode === 'canvas' ? t('Canvas', '画布') : t('Outline', '大纲')}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('Theme', '主题')}</p>
          <div
            role="group"
            aria-label={t('Theme', '主题')}
            className="mt-1.5 flex gap-1 rounded-xl border border-[rgb(var(--mm-glass-border)/0.12)] bg-[rgb(var(--mm-hover)/0.035)] p-1"
          >
            {(['auto', 'light', 'dark'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={theme === option}
                onClick={() => onThemeChange(option)}
                className={cn(
                  'h-9 min-w-0 flex-1 rounded-lg px-1 text-xs font-medium transition-colors',
                  theme === option
                    ? 'bg-[rgb(var(--mm-glass-bg)/0.75)] text-[rgb(var(--mm-ink-strong))] shadow-sm'
                    : 'text-[rgb(var(--mm-ink)/0.58)] hover:text-[rgb(var(--mm-ink-strong))]',
                )}
              >
                {option === 'auto'
                  ? t('Auto', '自动')
                  : option === 'light'
                    ? t('Light', '浅色')
                    : t('Dark', '深色')}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.66)]">
          {t('Branch layout', '分支布局')}
        </p>
        <div
          role="group"
          aria-label={t('Branch layout', '分支布局')}
          className="mt-1.5 flex rounded-xl bg-[rgb(var(--mm-hover)/0.055)] p-1"
        >
          {(['auto', 'both', 'right'] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              aria-pressed={direction === mode}
              onClick={() => onDirectionChange(mode)}
              className="h-9 flex-1 rounded-lg text-xs font-medium text-[rgb(var(--mm-ink)/0.68)] aria-pressed:bg-[rgb(var(--mm-glass-bg))] aria-pressed:text-[rgb(var(--mm-ink))] aria-pressed:shadow-sm"
            >
              {mode === 'auto'
                ? t('Auto', '自动')
                : mode === 'both'
                  ? t('Both sides', '双侧')
                  : t('Right', '向右')}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4">
        <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.58)]">
          {t('Canvas color', '画布颜色')}
        </p>
        <div className="mt-2 flex items-center gap-2">
          {CANVAS_BACKGROUNDS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setAppearance((current) => ({ ...current, background: entry.id }))}
              disabled={locked}
              aria-label={t(`Use ${entry.name[0]} canvas`, `使用${entry.name[1]}画布`)}
              aria-pressed={appearance.background === entry.id}
              title={t(entry.name[0], entry.name[1])}
              className={cn(
                'size-9 rounded-full border transition-transform hover:scale-110',
                appearance.background === entry.id
                  ? 'ring-2 ring-[rgb(var(--mm-ink)/0.70)] ring-offset-2 ring-offset-[rgb(var(--mm-glass-bg))]'
                  : 'border-[rgb(var(--mm-glass-border)/0.15)]',
                locked && 'pointer-events-none opacity-40',
              )}
              style={{ backgroundColor: entry.color }}
            />
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('Pattern', '纹理')}</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {CANVAS_PATTERNS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setAppearance((current) => ({ ...current, pattern: entry.id }))}
              disabled={locked}
              aria-pressed={appearance.pattern === entry.id}
              className={cn(
                'flex min-h-10 flex-col min-[380px]:flex-row items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] transition-colors',
                appearance.pattern === entry.id
                  ? 'border-[rgb(var(--mm-ink)/0.62)] bg-[rgb(var(--mm-hover)/0.05)]'
                  : 'border-[rgb(var(--mm-glass-border)/0.10)] hover:bg-[rgb(var(--mm-hover)/0.04)]',
                locked && 'pointer-events-none opacity-40',
              )}
            >
              <span
                className="size-4 shrink-0 rounded border border-[rgb(var(--mm-glass-border)/0.10)] bg-[rgb(var(--mm-glass-bg)/0.70)]"
                style={patternPreview(entry.id)}
                aria-hidden="true"
              />
              <span>{t(entry.name[0], entry.name[1])}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('Font', '字体')}</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {MINDMAP_FONTS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setAppearance((current) => ({ ...current, font: entry.id }))}
              disabled={locked}
              aria-pressed={appearance.font === entry.id}
              title={t(entry.name[0], entry.name[1])}
              className={cn(
                'flex flex-col items-start gap-1 rounded-lg border px-2 py-1.5 transition-colors',
                appearance.font === entry.id
                  ? 'border-[rgb(var(--mm-ink)/0.62)] bg-[rgb(var(--mm-hover)/0.05)]'
                  : 'border-[rgb(var(--mm-glass-border)/0.10)] hover:bg-[rgb(var(--mm-hover)/0.04)]',
                locked && 'pointer-events-none opacity-40',
              )}
            >
              <span
                className="text-[13px] leading-none text-[rgb(var(--mm-ink)/0.80)]"
                style={{ fontFamily: entry.family }}
              >
                Aa 文
              </span>
              <span
                className="text-[11px] text-[rgb(var(--mm-ink)/0.50)]"
                style={{ fontFamily: entry.family }}
              >
                {t(entry.name[0], entry.name[1])}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-[rgb(var(--mm-ink)/0.58)]">
          {t('Zoom rendering', '缩放方式')}
        </p>
        <div
          role="radiogroup"
          aria-label={t('Zoom rendering', '缩放方式')}
          className="mt-2 grid grid-cols-2 gap-1.5"
        >
          {[
            {
              id: 'transform' as const,
              label: 'Transform',
              note: t('Performance first', '性能优先'),
            },
            {
              id: 'css-zoom' as const,
              label: 'CSS Zoom',
              note: t('Clarity first', '清晰优先'),
            },
          ].map((option) => {
            const active = zoomMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setZoomMode(option.id)}
                className={cn(
                  'flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors',
                  active
                    ? 'border-[rgb(var(--mm-ink)/0.55)] bg-[rgb(var(--mm-hover)/0.06)]'
                    : 'border-[rgb(var(--mm-glass-border)/0.10)] hover:bg-[rgb(var(--mm-hover)/0.04)]',
                )}
              >
                <span className="text-xs font-semibold text-[rgb(var(--mm-ink)/0.78)]">
                  {option.label}
                </span>
                <span className="mt-0.5 text-[11px] text-[rgb(var(--mm-ink)/0.62)]">
                  {option.note}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <details className="mt-4 border-t border-[rgb(var(--mm-hover)/0.12)] pt-2">
        <summary className="cursor-pointer py-2 text-xs font-medium">
          {t('File info', '文件信息')}
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          {[
            [t('Nodes', '节点'), String(nodes.length)],
            [t('Roots', '根节点'), String(nodes.filter((node) => node.parentId === null).length)],
            [t('Created', '创建'), formatFileDate(file.createdAt)],
            [t('Updated', '更新'), formatFileDate(file.updatedAt)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-[rgb(var(--mm-hover)/0.035)] px-2 py-1.5">
              <p className="text-[11px] uppercase tracking-[0.1em] text-[rgb(var(--mm-ink)/0.6)]">
                {label}
              </p>
              <p className="mt-0.5 font-mono text-xs text-[rgb(var(--mm-ink)/0.75)]">{value}</p>
            </div>
          ))}
          <div className="col-span-2 rounded-lg bg-[rgb(var(--mm-hover)/0.035)] px-2 py-1.5">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[rgb(var(--mm-ink)/0.6)]">
              {t('Storage', '存储')}
            </p>
            <p
              className={cn(
                'mt-0.5 break-words font-mono text-xs',
                storage.backend === 'localstorage'
                  ? 'text-danger'
                  : 'text-[rgb(var(--mm-ink)/0.75)]',
              )}
              title={storageSummary(storage)}
            >
              {storageSummary(storage)}
            </p>
          </div>
        </div>
      </details>
      <p className="mt-3 text-[11px] leading-relaxed text-[rgb(var(--mm-ink)/0.6)]">
        {t(
          'Browser page zoom can be reset with Cmd/Ctrl + 0.',
          '浏览器页面被放大后，可按 ⌘/Ctrl + 0 重置页面缩放。',
        )}
      </p>
    </div>
  );
}
