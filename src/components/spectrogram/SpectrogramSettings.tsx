import { useState } from 'react';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import {
  DEFAULT_SETTINGS,
  FFT_SIZES,
  type PeakCount,
  type SpectrogramSettings,
} from '../../lib/audio/spectrum';
import { CloseIcon, RotateCcwIcon } from '../icons';

interface SpectrogramSettingsProps {
  settings: SpectrogramSettings;
  maxFrequency: number;
  onClose: () => void;
  onChange: (patch: Partial<SpectrogramSettings>) => void;
  onResetMaxHold: () => void;
}

const fieldLabel = 'grid min-w-0 gap-1.5 text-[13px] text-muted';
const inputClass =
  'h-10 min-w-0 w-full rounded-xl border border-line-strong bg-paper px-3 font-mono text-base text-ink focus:border-accent sm:text-sm';

function NumberField({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className={fieldLabel}>
      <span>{label}</span>
      <span className="relative">
        <input
          type="number"
          value={draft ?? value}
          min={min}
          max={max}
          step={step}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') setDraft(null);
          }}
          onBlur={(event) => {
            const next = event.currentTarget.valueAsNumber;
            setDraft(null);
            if (Number.isFinite(next) && next !== value)
              onChange(Math.min(max, Math.max(min, next)));
          }}
          className={cn(
            inputClass,
            suffix && 'pr-8! [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none',
          )}
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted">
            {suffix}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export function SpectrogramSettings({
  settings,
  maxFrequency,
  onClose,
  onChange,
  onResetMaxHold,
}: SpectrogramSettingsProps) {
  return (
    <div className="grid content-start gap-[clamp(0.5rem,4svh-1.25rem,1rem)] text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 id="spectrum-settings" className="text-base font-semibold">
          {t('Analysis settings', '分析设置')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="grid size-9 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
          aria-label={t('Close settings', '关闭设置')}
        >
          <CloseIcon size={16} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={fieldLabel}>
          <span>{t('FFT size', 'FFT 大小')}</span>
          <select
            value={settings.fftSize}
            onChange={(event) =>
              onChange({ fftSize: Number(event.target.value) as SpectrogramSettings['fftSize'] })
            }
            className={inputClass}
          >
            {FFT_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <label className={fieldLabel}>
          <span>{t('Peak labels', '峰值标注数量')}</span>
          <select
            value={settings.peakCount}
            onChange={(event) => onChange({ peakCount: Number(event.target.value) as PeakCount })}
            className={inputClass}
          >
            {[3, 4, 5].map((count) => (
              <option key={count} value={count}>
                {t(String(count), `${count} 个`)}
              </option>
            ))}
          </select>
        </label>

        <div className="col-span-2 grid grid-cols-2 gap-3">
          <NumberField
            label={t('Min frequency', '最低频率')}
            value={settings.freqMin}
            min={10}
            max={Math.floor(maxFrequency / 1.2)}
            step={1}
            suffix="Hz"
            onChange={(freqMin) => onChange({ freqMin })}
          />
          <NumberField
            label={t('Max frequency', '最高频率')}
            value={settings.freqMax}
            min={100}
            max={maxFrequency}
            step={1}
            suffix="Hz"
            onChange={(freqMax) => onChange({ freqMax })}
          />
        </div>
        <div className="col-span-2 grid grid-cols-2 gap-3">
          <NumberField
            label={t('Min level', '电平下限')}
            value={settings.dbMin}
            min={-160}
            max={-30}
            step={5}
            suffix="dB"
            onChange={(dbMin) => onChange({ dbMin })}
          />
          <NumberField
            label={t('Max level', '电平上限')}
            value={settings.dbMax}
            min={-80}
            max={0}
            step={5}
            suffix="dB"
            onChange={(dbMax) => onChange({ dbMax })}
          />
        </div>
      </div>
      <div className="grid gap-2 border-y border-line py-3">
        <label className={fieldLabel}>
          <span className="flex items-center justify-between">
            {t('Smoothing', '平滑系数')}
            <span className="font-mono text-ink">{settings.smoothing.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={0}
            max={0.95}
            step={0.05}
            value={settings.smoothing}
            onChange={(event) => onChange({ smoothing: Number(event.target.value) })}
            className="h-6 w-full accent-accent"
          />
        </label>
        <label className={fieldLabel}>
          <span className="flex items-center justify-between">
            {t('Time window', '时间窗口')}
            <span className="font-mono text-ink">{settings.historySeconds} s</span>
          </span>
          <input
            type="range"
            min={5}
            max={60}
            step={5}
            value={settings.historySeconds}
            onChange={(event) => onChange({ historySeconds: Number(event.target.value) })}
            className="h-6 w-full accent-accent"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-[13px]">
        <div className="flex items-center gap-1">
          {t('Peak hold', '峰值保持')}
          <button
            type="button"
            role="switch"
            aria-checked={settings.maxHold}
            aria-label={t('Peak hold', '峰值保持')}
            onClick={() => onChange({ maxHold: !settings.maxHold })}
            className="inline-flex h-9 w-11 items-center justify-center rounded-full"
          >
            <span
              className={cn(
                'relative h-5 w-9 rounded-full ring-1 ring-inset transition-colors',
                settings.maxHold ? 'bg-accent ring-accent' : 'bg-sunken ring-line-strong',
              )}
            >
              <span
                className="absolute left-[3px] top-[3px] size-3.5 rounded-full bg-white shadow-sm transition-transform"
                style={{
                  transform: `translateX(${settings.maxHold ? 16 : 0}px)`,
                }}
              />
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onResetMaxHold}
          disabled={!settings.maxHold}
          className="flex h-9 items-center gap-1.5 text-accent hover:underline disabled:opacity-40"
        >
          <RotateCcwIcon size={14} />
          {t('Reset peaks', '重置峰值')}
        </button>
      </div>
      <button
        type="button"
        className="h-10 rounded-full border border-line-strong text-[13px] font-medium hover:bg-sunken"
        onClick={() => onChange(DEFAULT_SETTINGS)}
      >
        {t('Restore defaults', '恢复默认设置')}
      </button>
      <p className="text-xs leading-relaxed text-muted">
        {t(
          `Frequency limit · ${maxFrequency.toLocaleString()} Hz`,
          `频率上限 · ${maxFrequency.toLocaleString()} Hz`,
        )}
        <br />
        {t(
          'Changing the scale, FFT size or time window clears history.',
          '调整坐标范围、FFT 大小或时间窗口会清空历史声谱。',
        )}
      </p>
    </div>
  );
}
