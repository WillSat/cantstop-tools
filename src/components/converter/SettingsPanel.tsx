import { useId } from 'react';
import type { CSSProperties } from 'react';
import {
  MODE_META,
  OUTPUT_FORMATS,
  OUTPUT_FORMAT_MAP,
  modeDisabledReason,
  type Mode,
  type OutputFormat,
} from '../../lib/formats';
import type { ConversionSettings } from '../../hooks/useImageJobs';
import { cn, qualifyQuality } from '../../lib/utils';
import { Button } from '../ui/Button';
import {
  CheckIcon,
  ChevronDownIcon,
  DownloadTrayIcon,
  InfoIcon,
  LockIcon,
  SlidersIcon,
} from '../icons';

interface SettingsPanelProps {
  settings: ConversionSettings;
  disabled?: boolean;
  isConverting: boolean;
  needsConvertCount: number;
  doneCount: number;
  hasJobs: boolean;
  runProgress: { total: number; done: number };
  isZipping: boolean;
  onConvert: () => void;
  onDownloadAll: () => void;
  setFormat: (format: OutputFormat) => void;
  setMode: (mode: Mode) => void;
  setQuality: (quality: number) => void;
  setBackground: (background: string) => void;
}

function FormatPicker({
  value,
  onChange,
  disabled,
}: {
  value: OutputFormat;
  onChange: (format: OutputFormat) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {OUTPUT_FORMATS.map((format) => {
        const active = format.id === value;
        const modes = format.modes;
        return (
          <button
            key={format.id}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(format.id)}
            className={cn(
              'group relative flex flex-col items-start gap-1 rounded-xl border px-2.5 py-2.5 text-left transition-colors duration-200',
              active
                ? 'border-ink bg-ink text-paper'
                : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken/50',
              disabled && 'pointer-events-none opacity-60',
            )}
          >
            <span className="flex w-full items-center justify-between">
              <span className="font-mono text-[12.5px] tracking-[0.03em]">{format.name}</span>
              {active ? (
                <span className="flex size-3.5 items-center justify-center rounded-full bg-paper/20">
                  <CheckIcon size={9} />
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                'font-mono text-[8px] leading-tight tracking-[0.05em]',
                active ? 'text-paper/60' : 'text-faint',
              )}
            >
              {modes.includes('lossy') && modes.includes('lossless')
                ? 'LOSSY+LOSSLESS'
                : modes.includes('lossless')
                  ? 'LOSSLESS'
                  : 'LOSSY'}
            </span>
          </button>
        );
      })}
      <div
        className="relative flex cursor-not-allowed flex-col items-start gap-1 rounded-xl border border-dashed border-line px-2.5 py-2.5 text-left opacity-60"
        title="浏览器缺少 HEVC 编码器，无法导出 HEIF。可以导出 AVIF 作为现代替代。"
      >
        <span className="flex w-full items-center justify-between">
          <span className="font-mono text-[12.5px] tracking-[0.03em] text-faint">HEIF</span>
          <LockIcon size={10} className="text-faint" />
        </span>
        <span className="font-mono text-[8px] leading-tight tracking-[0.05em] text-faint">
          仅支持读取
        </span>
      </div>
    </div>
  );
}

function ModePicker({
  format,
  value,
  onChange,
  disabled,
}: {
  format: OutputFormat;
  value: Mode;
  onChange: (mode: Mode) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(Object.keys(MODE_META) as Mode[]).map((mode) => {
        const meta = MODE_META[mode];
        const active = value === mode;
        const reason = modeDisabledReason(format, mode);
        const blocked = Boolean(reason) || disabled;
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            disabled={blocked}
            title={reason ?? undefined}
            onClick={() => onChange(mode)}
            className={cn(
              'relative flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors duration-200',
              active
                ? 'border-accent/60 bg-accent-soft/70'
                : 'border-line bg-surface hover:border-line-strong hover:bg-sunken/40',
              reason && 'opacity-45',
              disabled && 'pointer-events-none opacity-50',
            )}
          >
            <span className="flex items-center justify-between">
              <span className="flex items-baseline gap-1.5">
                <span className="text-[12.5px] font-medium text-ink">{meta.label}</span>
                <span className="font-mono text-[8px] tracking-[0.08em] text-faint">{meta.en}</span>
              </span>
              {active ? (
                <span className="flex size-3.5 items-center justify-center rounded-full bg-accent text-accent-contrast">
                  <CheckIcon size={9} />
                </span>
              ) : null}
            </span>
            <span className="text-[10.5px] leading-snug text-muted">{meta.description}</span>
          </button>
        );
      })}
    </div>
  );
}

function QualityControl({
  quality,
  onChange,
  disabled,
}: {
  quality: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const percent = ((quality - 1) / 99) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-[12.5px] font-medium text-ink">
          质量
        </label>
        <span className="flex items-baseline gap-2">
          <span className="font-mono text-[12px] tabular-nums text-ink">{quality}</span>
          <span className="text-[10.5px] text-faint">{qualifyQuality(quality)}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={1}
        max={100}
        step={1}
        value={quality}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="quality-range mt-2.5"
        style={{ '--pct': `${percent}%` } as CSSProperties}
        aria-valuetext={`质量 ${quality}，${qualifyQuality(quality)}`}
      />
      <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
        <span>更小体积</span>
        <span>更高画质</span>
      </div>
    </div>
  );
}

function AdvancedOptions({
  format,
  background,
  setBackground,
  disabled,
}: {
  format: OutputFormat;
  background: string;
  setBackground: (value: string) => void;
  disabled?: boolean;
}) {
  const spec = OUTPUT_FORMAT_MAP[format];
  const swatches = [
    { value: '#ffffff', label: '白色' },
    { value: '#f5f2ea', label: '纸色' },
    { value: '#161714', label: '墨色' },
  ];

  return (
    <details className="group border-t border-line pt-4">
      <summary className="flex cursor-pointer select-none list-none items-center justify-between text-[11.5px] text-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <SlidersIcon size={13} />
          高级选项
        </span>
        <ChevronDownIcon size={14} className="transition-transform duration-300 group-open:rotate-180" />
      </summary>

      <div className="mt-4 space-y-4">
        {!spec.supportsAlpha ? (
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] text-ink">透明区域背景</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-faint">
                {spec.name}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {swatches.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  disabled={disabled}
                  aria-label={`${swatch.label}背景`}
                  aria-pressed={background.toLowerCase() === swatch.value}
                  onClick={() => setBackground(swatch.value)}
                  className={cn(
                    'size-7 rounded-full border transition-transform duration-200',
                    background.toLowerCase() === swatch.value
                      ? 'scale-105 border-ink ring-1 ring-ink ring-offset-2 ring-offset-surface'
                      : 'border-line-strong hover:scale-105',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                  style={{ backgroundColor: swatch.value }}
                />
              ))}
              <span className="ml-1 text-[10.5px] text-faint">
                其余格式会保留透明通道
              </span>
            </div>
          </div>
        ) : (
          <p className="flex items-start gap-2 text-[10.5px] leading-relaxed text-faint">
            <LockIcon size={13} className="mt-0.5 shrink-0 text-accent" />
            {spec.name} 支持透明通道，透明区域会被完整保留。
          </p>
        )}

        <p className="flex items-start gap-2 rounded-xl bg-sunken/70 px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
          <InfoIcon size={13} className="mt-0.5 shrink-0" />
          导出时不写入 EXIF、GPS 与相机信息，并将颜色统一到 sRGB。
        </p>

        <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
          Encoder · {spec.codec}
        </p>
      </div>
    </details>
  );
}

export function SettingsPanel({
  settings,
  disabled,
  isConverting,
  needsConvertCount,
  doneCount,
  hasJobs,
  runProgress,
  isZipping,
  onConvert,
  onDownloadAll,
  setFormat,
  setMode,
  setQuality,
  setBackground,
}: SettingsPanelProps) {
  const spec = OUTPUT_FORMAT_MAP[settings.format];
  const modeMeta = MODE_META[settings.mode];

  const allDone = hasJobs && !isConverting && doneCount > 0 && needsConvertCount === 0;
  const buttonLabel = !hasJobs
    ? '选择图片后开始'
    : isConverting
      ? `正在转换 ${runProgress.done} / ${runProgress.total}`
      : needsConvertCount > 0
        ? `转换 ${needsConvertCount} 张图片`
        : '全部已转换';

  return (
    <div
      id="export-settings"
      className="scroll-mt-24 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="mono-label">02</span>
          <h2 className="text-[13px] font-medium text-ink">导出设置</h2>
        </div>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
          {spec.name} · {modeMeta.en}
        </span>
      </div>

      <div className="space-y-5 px-5 py-5">
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-[12.5px] font-medium text-ink">输出格式</h3>
            <span className="font-mono text-[9.5px] text-faint">6 FORMATS</span>
          </div>
          <FormatPicker
            value={settings.format}
            onChange={setFormat}
            disabled={disabled}
          />
          <p className="mt-2.5 text-[10.5px] leading-relaxed text-faint">
            {spec.description}
          </p>
        </section>

        <section className="border-t border-line pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-[12.5px] font-medium text-ink">压缩方式</h3>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
              {modeMeta.en}
            </span>
          </div>
          <ModePicker
            format={settings.format}
            value={settings.mode}
            onChange={setMode}
            disabled={disabled}
          />
          <p className="mt-2.5 text-[10.5px] leading-relaxed text-faint">
            {modeMeta.detail}
            {!spec.modes.includes('lossy') || !spec.modes.includes('lossless')
              ? ` ${spec.name} 仅支持${spec.modes.includes('lossy') ? '有损' : '无损'}压缩。`
              : ''}
          </p>
        </section>

        {settings.mode === 'lossy' && spec.modes.includes('lossy') ? (
          <section className="border-t border-line pt-4">
            <QualityControl
              quality={settings.quality}
              onChange={setQuality}
              disabled={disabled}
            />
            <p className="mt-2.5 text-[10.5px] leading-relaxed text-faint">{spec.qualityHint}</p>
          </section>
        ) : null}

        <AdvancedOptions
          format={settings.format}
          background={settings.background}
          setBackground={setBackground}
          disabled={disabled}
        />
      </div>

      <div className="border-t border-line px-5 py-4">
        {allDone ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[12px] text-success">
                <span className="flex size-4 items-center justify-center rounded-full bg-accent-soft">
                  <CheckIcon size={10} />
                </span>
                已完成 {doneCount} 张
              </span>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
                {spec.name} · {modeMeta.en}
              </span>
            </div>
            <Button
              size="lg"
              className="mt-3 w-full"
              loading={isZipping}
              onClick={onDownloadAll}
              icon={<DownloadTrayIcon size={15} />}
            >
              下载全部 ZIP
            </Button>
            <p className="mt-2.5 text-center text-[10px] leading-relaxed text-faint">
              修改上方任一设置后，即可用新参数重新转换
            </p>
          </div>
        ) : (
          <>
            <Button
              size="lg"
              className="w-full"
              loading={isConverting}
              disabled={!hasJobs || isConverting || needsConvertCount === 0}
              onClick={onConvert}
              title="快捷键：⌘ / Ctrl + Enter"
              aria-keyshortcuts="Meta+Enter Control+Enter"
            >
              {buttonLabel}
            </Button>
            <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-faint">
              <LockIcon size={11} />
              处理全程在本地完成，可随时离开页面
            </div>
            {doneCount > 0 && !isConverting ? (
              <p className="mt-2 text-center text-[10.5px] text-muted">
                已有 {doneCount} 张转换完成，可在左侧下载或打包
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
