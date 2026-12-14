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
import type { ConversionSettings, ImageJob } from '../../hooks/useImageJobs';
import { t } from '../../lib/i18n';
import { cn, qualifyQuality } from '../../lib/utils';
import { Button } from '../ui/Button';
import { CheckIcon, ChevronDownIcon, InfoIcon, SlidersIcon } from '../icons';
import { RunProgress } from './RunProgress';

interface SettingsPanelProps {
  settings: ConversionSettings;
  disabled?: boolean;
  isConverting: boolean;
  needsConvertCount: number;
  doneCount: number;
  hasJobs: boolean;
  runProgress: { total: number; done: number };
  overallProgress: number;
  activeJob?: ImageJob;
  onConvert: () => void;
  onCancel: () => void;
  setFormat: (format: OutputFormat) => void;
  setMode: (mode: Mode) => void;
  setQuality: (quality: number) => void;
  setBackground: (background: string) => void;
  setPreserveMetadata: (value: boolean) => void;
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
  const noteId = useId();
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {OUTPUT_FORMATS.map((format) => {
          const active = format.id === value;
          const hasBothModes = format.modes.includes('lossy') && format.modes.includes('lossless');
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
                {hasBothModes
                  ? 'LOSSY+LOSSLESS'
                  : format.modes.includes('lossless')
                    ? 'LOSSLESS'
                    : 'LOSSY'}
              </span>
            </button>
          );
        })}
        <div
          aria-disabled="true"
          aria-describedby={noteId}
          className="relative flex cursor-not-allowed flex-col items-start gap-1 rounded-xl border border-dashed border-line px-2.5 py-2.5 text-left opacity-60"
        >
          <span className="font-mono text-[12.5px] tracking-[0.03em] text-faint">HEIF</span>
          <span className="font-mono text-[8px] leading-tight tracking-[0.05em] text-faint">
            {t('Read only', '仅支持读取')}
          </span>
        </div>
      </div>
      <p id={noteId} className="mt-2 text-[10px] leading-relaxed text-faint">
        {t(
          'HEIF is read-only here because the browser has no HEVC encoder. Export AVIF instead.',
          '浏览器缺少 HEVC 编码器，HEIF 仅支持读取；可导出 AVIF 作为替代。',
        )}
      </p>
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
  const noteId = useId();
  const disabledReasons = (Object.keys(MODE_META) as Mode[])
    .map((mode) => ({ mode, reason: modeDisabledReason(format, mode) }))
    .filter((item) => item.reason !== null);

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(MODE_META) as Mode[]).map((mode) => {
          const meta = MODE_META[mode];
          const active = value === mode;
          const reason = modeDisabledReason(format, mode);
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              disabled={Boolean(reason) || disabled}
              aria-describedby={reason ? noteId : undefined}
              onClick={() => onChange(mode)}
              className={cn(
                'relative flex flex-col gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors duration-200',
                active
                  ? 'border-accent/60 bg-accent-soft/70'
                  : 'border-line bg-surface hover:border-line-strong hover:bg-sunken/40',
                reason && 'opacity-45',
                disabled && 'pointer-events-none opacity-50',
              )}
            >
              <span className="flex items-center justify-between">
                <span className="flex items-baseline gap-1.5">
                  <span className="text-[12.5px] font-medium text-ink">
                    {t(meta.label[0], meta.label[1])}
                  </span>
                  <span className="font-mono text-[8px] tracking-[0.08em] text-faint">
                    {meta.en}
                  </span>
                </span>
                {active ? (
                  <span className="flex size-3.5 items-center justify-center rounded-full bg-accent text-accent-contrast">
                    <CheckIcon size={9} />
                  </span>
                ) : null}
              </span>
              <span className="text-[10.5px] leading-snug text-muted">
                {t(meta.description[0], meta.description[1])}
              </span>
            </button>
          );
        })}
      </div>
      {disabledReasons.length > 0 ? (
        <p id={noteId} className="mt-2 text-[10.5px] leading-relaxed text-faint">
          {disabledReasons.map((item) => item.reason).join(' ')}
        </p>
      ) : null}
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
          {t('Quality', '质量')}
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
        className="quality-range mt-2"
        style={{ '--pct': `${percent}%` } as CSSProperties}
        aria-valuetext={t(
          `Quality ${quality}, ${qualifyQuality(quality)}`,
          `质量 ${quality}，${qualifyQuality(quality)}`,
        )}
      />
    </div>
  );
}

function AdvancedOptions({
  format,
  background,
  preserveMetadata,
  setBackground,
  setPreserveMetadata,
  disabled,
}: {
  format: OutputFormat;
  background: string;
  preserveMetadata: boolean;
  setBackground: (value: string) => void;
  setPreserveMetadata: (value: boolean) => void;
  disabled?: boolean;
}) {
  const spec = OUTPUT_FORMAT_MAP[format];
  const metadataSupported = format === 'jpg' || format === 'png';
  const swatches = [
    { value: '#ffffff', label: t('White', '白色') },
    { value: '#f5f2ea', label: t('Paper', '纸色') },
    { value: '#161714', label: t('Ink', '墨色') },
  ];

  return (
    <details className="group border-t border-line pt-4">
      <summary className="flex min-h-9 cursor-pointer select-none list-none items-center justify-between py-1.5 text-[11.5px] text-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <SlidersIcon size={13} />
          {t('Advanced options', '高级选项')}
        </span>
        <ChevronDownIcon
          size={14}
          className="transition-transform duration-300 group-open:rotate-180"
        />
      </summary>

      <div className="mt-4 space-y-4">
        <label
          className={cn(
            'flex items-start gap-3 rounded-xl border border-line bg-surface px-3 py-3 transition-colors',
            metadataSupported
              ? 'cursor-pointer hover:border-line-strong'
              : 'cursor-not-allowed opacity-60',
          )}
        >
          <input
            type="checkbox"
            checked={metadataSupported && preserveMetadata}
            disabled={disabled || !metadataSupported}
            onChange={(event) => setPreserveMetadata(event.target.checked)}
            className="mt-0.5 size-3.5 accent-[var(--accent)]"
          />
          <span className="min-w-0">
            <span className="block text-[11.5px] text-ink">
              {t('Preserve image metadata', '保留图片元数据')}
            </span>
            <span className="mt-0.5 block text-[10px] leading-relaxed text-faint">
              {metadataSupported
                ? t(
                    'Keep EXIF/XMP metadata in JPG or PNG output. GPS data in EXIF is kept too; colours are still normalized to sRGB.',
                    '在 JPG 或 PNG 输出中保留 EXIF/XMP 元数据；EXIF 中的 GPS 位置也会保留，颜色仍统一到 sRGB。',
                  )
                : t(
                    'Metadata preservation is available for JPG and PNG output. Choose one of those formats to enable it.',
                    '仅 JPG 与 PNG 输出支持保留元数据；切换到这两种格式后可启用。',
                  )}
            </span>
          </span>
        </label>

        {!spec.supportsAlpha ? (
          <div>
            <div className="text-[11.5px] text-ink">
              {t('Transparent area background', '透明区域背景')}
            </div>
            <div className="mt-2 flex items-center gap-2">
              {swatches.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  disabled={disabled}
                  aria-label={t(`${swatch.label} background`, `${swatch.label}背景`)}
                  aria-pressed={background.toLowerCase() === swatch.value}
                  onClick={() => setBackground(swatch.value)}
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full transition-transform duration-200',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'block size-6 rounded-full border transition-transform duration-200',
                      background.toLowerCase() === swatch.value
                        ? 'scale-105 border-ink ring-1 ring-ink ring-offset-2 ring-offset-surface'
                        : 'border-line-strong hover:scale-105',
                    )}
                    style={{ backgroundColor: swatch.value }}
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[10.5px] text-muted">
            {t('Alpha channel is preserved.', '透明通道会被保留。')}
          </p>
        )}

        <p className="flex items-start gap-2 rounded-xl bg-sunken/70 px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
          <InfoIcon size={13} className="mt-0.5 shrink-0" />
          {metadataSupported && preserveMetadata
            ? t(
                'EXIF/XMP metadata, including any GPS location data, will be preserved in the export.',
                '导出时会保留 EXIF/XMP 元数据，包括其中可能存在的 GPS 位置信息。',
              )
            : metadataSupported
              ? t(
                  'EXIF and GPS are stripped on export, and colors are normalized to sRGB.',
                  '导出时移除 EXIF、GPS，并将颜色统一到 sRGB。',
                )
              : t(
                  'This output format strips metadata. Export as JPG or PNG and enable preservation to keep it.',
                  '此输出格式会移除元数据；导出为 JPG/PNG 并开启保留后才会保存。',
                )}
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
  overallProgress,
  activeJob,
  onConvert,
  onCancel,
  setFormat,
  setMode,
  setQuality,
  setBackground,
  setPreserveMetadata,
}: SettingsPanelProps) {
  const spec = OUTPUT_FORMAT_MAP[settings.format];
  const allDone = hasJobs && !isConverting && doneCount > 0 && needsConvertCount === 0;
  const buttonLabel = isConverting
    ? t(
        `Converting ${runProgress.done} / ${runProgress.total}`,
        `正在转换 ${runProgress.done} / ${runProgress.total}`,
      )
    : t(
        `Convert ${needsConvertCount} image${needsConvertCount === 1 ? '' : 's'}`,
        `转换 ${needsConvertCount} 张图片`,
      );

  return (
    <div
      id="export-settings"
      className="scroll-mt-24 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
    >
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[13px] font-medium text-ink">{t('Export settings', '导出设置')}</h2>
      </div>

      <div className="space-y-5 px-5 py-5">
        <section>
          <h3 className="mb-2.5 text-[12.5px] font-medium text-ink">
            {t('Output format', '输出格式')}
          </h3>
          <FormatPicker value={settings.format} onChange={setFormat} disabled={disabled} />
          <p className="mt-2.5 text-[10.5px] text-faint">
            {t(spec.description[0], spec.description[1])}
          </p>
        </section>

        <section className="border-t border-line pt-4">
          <h3 className="mb-2.5 text-[12.5px] font-medium text-ink">
            {t('Compression', '压缩方式')}
          </h3>
          <ModePicker
            format={settings.format}
            value={settings.mode}
            onChange={setMode}
            disabled={disabled}
          />
        </section>

        {settings.mode === 'lossy' && spec.modes.includes('lossy') ? (
          <section className="border-t border-line pt-4">
            <QualityControl quality={settings.quality} onChange={setQuality} disabled={disabled} />
          </section>
        ) : null}

        <AdvancedOptions
          format={settings.format}
          background={settings.background}
          preserveMetadata={settings.preserveMetadata}
          setBackground={setBackground}
          setPreserveMetadata={setPreserveMetadata}
          disabled={disabled}
        />
      </div>

      {!allDone ? (
        <div className="border-t border-line px-5 py-4">
          {hasJobs ? (
            <>
              <Button
                size="lg"
                className="w-full"
                loading={isConverting}
                disabled={isConverting || needsConvertCount === 0}
                onClick={onConvert}
                title={t('Shortcut: ⌘ / Ctrl + Enter', '快捷键：⌘ / Ctrl + Enter')}
                aria-keyshortcuts="Meta+Enter Control+Enter"
              >
                {buttonLabel}
              </Button>
              <RunProgress
                layout="inline"
                className="mt-3 lg:hidden"
                isConverting={isConverting}
                runProgress={runProgress}
                overallProgress={overallProgress}
                activeJob={activeJob}
                onCancel={onCancel}
              />
            </>
          ) : (
            <p className="py-1 text-center text-[10.5px] text-faint">
              {t('Add images to start', '选择图片后开始')}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
