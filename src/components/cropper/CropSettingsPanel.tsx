import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { t } from '../../lib/i18n';
import { cn, qualifyQuality } from '../../lib/utils';
import {
  CROP_FORMATS,
  RATIO_PRESETS,
  cropStageLabel,
  type CropOutputFormat,
  type RatioPresetId,
} from '../../lib/crop/presets';
import type { CropMode, CropStage, Point } from '../../lib/crop/geometry';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { RectifyPreview } from './RectifyPreview';

interface CropSettingsPanelProps {
  mode: CropMode;
  preset: RatioPresetId;
  customRatio: { width: number; height: number };
  pixelSize: { width: number; height: number };
  outputSize: { width: number; height: number };
  previewUrl: string;
  corners: Point[];
  quadValid: boolean;
  format: CropOutputFormat;
  quality: number;
  isExporting: boolean;
  exportStage: CropStage | null;
  onModeChange: (mode: CropMode) => void;
  onPresetChange: (preset: RatioPresetId) => void;
  onCustomRatioChange: (width: number, height: number) => void;
  onPixelSizeChange: (width: number, height: number) => void;
  onFormatChange: (format: CropOutputFormat) => void;
  onQualityChange: (quality: number) => void;
  onExport: () => void;
}

function NumberField({
  label,
  value,
  min,
  max,
  unit = 'px',
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string | null;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[10px] text-faint">{label}</span>
      <span className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={label}
          value={draft}
          onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ''))}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit();
              event.currentTarget.blur();
            }
          }}
          className={cn(
            'h-9 w-full rounded-lg border border-line bg-surface pl-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-colors focus:border-accent/60',
            unit ? 'pr-6' : 'pr-2.5',
          )}
        />
        {unit ? (
          <span className="pointer-events-none absolute right-2 font-mono text-[9px] text-faint">
            {unit}
          </span>
        ) : null}
      </span>
    </label>
  );
}

function ModeTabs({
  value,
  onChange,
  disabled,
}: {
  value: CropMode;
  onChange: (mode: CropMode) => void;
  disabled?: boolean;
}) {
  const modes: Array<{ id: CropMode; label: string }> = [
    { id: 'ratio', label: t('Ratio', '比例') },
    { id: 'pixel', label: t('Pixels', '像素') },
    { id: 'calibration', label: t('Calibrate', '校准') },
  ];

  return (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1"
      role="group"
      aria-label={t('Crop mode', '裁剪方式')}
    >
      {modes.map((mode) => {
        const active = value === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(mode.id)}
            className={cn(
              'h-8 rounded-lg text-[11.5px] transition-colors duration-200',
              active
                ? 'bg-surface font-medium text-ink shadow-sm'
                : 'text-muted hover:text-ink',
              disabled && 'pointer-events-none opacity-50',
            )}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
}

function RatioControls({
  preset,
  customRatio,
  disabled,
  onPresetChange,
  onCustomRatioChange,
}: {
  preset: RatioPresetId;
  customRatio: { width: number; height: number };
  disabled?: boolean;
  onPresetChange: (preset: RatioPresetId) => void;
  onCustomRatioChange: (width: number, height: number) => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5">
        {RATIO_PRESETS.map((item) => {
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onPresetChange(item.id)}
              className={cn(
                'h-8 rounded-lg border font-mono text-[11px] tracking-[0.02em] transition-colors duration-200',
                active
                  ? 'border-accent/50 bg-accent-soft text-ink'
                  : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
                disabled && 'pointer-events-none opacity-50',
              )}
            >
              {t(item.label[0], item.label[1])}
            </button>
          );
        })}
      </div>

      {preset === 'custom' ? (
        <div className="mt-2.5 flex items-end gap-2">
          <NumberField
            label={t('Ratio width', '比例宽')}
            value={customRatio.width}
            min={1}
            max={999}
            unit={null}
            onCommit={(width) => onCustomRatioChange(width, customRatio.height)}
          />
          <span className="pb-2 font-mono text-[10px] text-faint">:</span>
          <NumberField
            label={t('Ratio height', '比例高')}
            value={customRatio.height}
            min={1}
            max={999}
            unit={null}
            onCommit={(height) => onCustomRatioChange(customRatio.width, height)}
          />
        </div>
      ) : null}
    </div>
  );
}

export function CropSettingsPanel({
  mode,
  preset,
  customRatio,
  pixelSize,
  outputSize,
  previewUrl,
  corners,
  quadValid,
  format,
  quality,
  isExporting,
  exportStage,
  onModeChange,
  onPresetChange,
  onCustomRatioChange,
  onPixelSizeChange,
  onFormatChange,
  onQualityChange,
  onExport,
}: CropSettingsPanelProps) {
  const exportDisabled =
    isExporting || outputSize.width <= 0 || outputSize.height <= 0 || (mode === 'calibration' && !quadValid);
  const formatHint =
    format === 'jpg'
      ? t('JPG fills transparent areas with white.', 'JPG 会以白色填充透明区域。')
      : format === 'png'
        ? t('PNG is lossless and keeps the alpha channel.', 'PNG 无损，保留透明通道。')
        : t('WebP supports lossy compression and alpha channels.', 'WebP 支持有损压缩与透明通道。');

  return (
    <div
      id="crop-settings"
      className="scroll-mt-24 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
    >
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[13px] font-medium text-ink">{t('Crop settings', '裁剪设置')}</h2>
      </div>

      <div className="space-y-5 px-5 py-4">
        <ModeTabs value={mode} onChange={onModeChange} disabled={isExporting} />

        {mode === 'ratio' ? (
          <RatioControls
            preset={preset}
            customRatio={customRatio}
            disabled={isExporting}
            onPresetChange={onPresetChange}
            onCustomRatioChange={onCustomRatioChange}
          />
        ) : null}

        {mode === 'pixel' ? (
          <div className="flex items-end gap-2">
            <NumberField
              label={t('Width', '宽度')}
              value={pixelSize.width}
              min={16}
              max={8192}
              onCommit={(width) => onPixelSizeChange(width, pixelSize.height)}
            />
            <span className="pb-2 font-mono text-[10px] text-faint">×</span>
            <NumberField
              label={t('Height', '高度')}
              value={pixelSize.height}
              min={16}
              max={8192}
              onCommit={(height) => onPixelSizeChange(pixelSize.width, height)}
            />
          </div>
        ) : null}

        {mode === 'calibration' ? (
          <div className="space-y-2.5">
            <p className="text-[10.5px] leading-relaxed text-muted">
              {t(
                'Drag the four corners onto the quadrilateral in the image.',
                '拖动四个角，对齐画面中的四边形。',
              )}
            </p>
            <RectifyPreview
              previewUrl={previewUrl}
              corners={corners}
              outputWidth={outputSize.width}
              outputHeight={outputSize.height}
              valid={quadValid}
            />
            {!quadValid ? (
              <p className="text-[10px] text-danger">
                {t('The four corners must form a convex quadrilateral.', '四角需要形成一个凸四边形。')}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-baseline justify-between border-t border-line pt-3.5 text-[10.5px]">
          <span className="text-faint">{t('Output', '输出')}</span>
          <span className="font-mono tabular-nums text-ink">
            {outputSize.width} × {outputSize.height}
          </span>
        </div>
      </div>

      <div className="space-y-3.5 border-t border-line px-5 py-4">
        <div>
          <h3 className="mb-2 text-[11px] text-muted">{t('Export format', '导出格式')}</h3>
          <div className="grid grid-cols-3 gap-1.5">
          {CROP_FORMATS.map((item) => {
            const active = format === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                disabled={isExporting}
                onClick={() => onFormatChange(item.id)}
                className={cn(
                  'flex h-8 items-center justify-center rounded-lg border font-mono text-[11px] transition-colors duration-200',
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
                  isExporting && 'pointer-events-none opacity-50',
                )}
              >
                {item.label}
              </button>
            );
          })}
          </div>
        </div>

        {format !== 'png' ? (
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] text-muted">{t('Quality', '质量')}</span>
              <span className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] tabular-nums text-ink">{quality}</span>
                <span className="text-[10px] text-faint">{qualifyQuality(quality)}</span>
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              step={1}
              value={quality}
              aria-label={t('Export quality', '导出质量')}
              disabled={isExporting}
              onChange={(event) => onQualityChange(Number(event.target.value))}
              className="quality-range mt-1.5"
              style={{ '--pct': `${((quality - 1) / 99) * 100}%` } as CSSProperties}
            />
          </div>
        ) : null}

        <Button
          size="lg"
          className="w-full"
          loading={isExporting}
          disabled={exportDisabled}
          onClick={onExport}
        >
          {isExporting ? t('Exporting', '正在导出') : t('Export image', '导出图片')}
        </Button>

        {isExporting ? (
          <div>
            <ProgressBar indeterminate />
            <p className="mt-2 text-center text-[10px] text-faint" aria-live="polite">
              {exportStage ? cropStageLabel(exportStage) : t('Preparing', '准备中')}
            </p>
          </div>
        ) : (
          <p className="text-center text-[10px] leading-relaxed text-faint">{formatHint}</p>
        )}
      </div>
    </div>
  );
}
