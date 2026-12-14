import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { FFT_SIZES, type PeakCount, type SpectrogramSettings } from '../../lib/audio/spectrum';
import { CloseIcon, RotateCcwIcon } from '../icons';

interface SpectrogramSettingsProps {
  settings: SpectrogramSettings;
  maxFrequency: number;
  onClose: () => void;
  onChange: (patch: Partial<SpectrogramSettings>) => void;
  onResetMaxHold: () => void;
}

const fieldLabel = 'flex flex-col gap-1.5 text-[10.5px] text-white/70';
const inputClass =
  'h-9 w-full rounded-md border border-white/10 bg-white/[0.035] px-2.5 font-mono text-[11px] text-white/90 outline-none transition-colors focus:border-white/35';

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
  return (
    <label className={fieldLabel}>
      <span>{label}</span>
      <span className="relative">
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next)) onChange(next);
          }}
          className={cn(inputClass, suffix && 'pr-9')}
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-white/65">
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
    <div
      className="mt-3 rounded-[18px] border border-white/10 bg-[#111316] p-4"
      style={{ colorScheme: 'dark' }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[12px] font-medium text-white/85">{t('Settings', '设置')}</h2>
        <button
          type="button"
          onClick={onClose}
          className="flex size-9 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/8 hover:text-white"
          aria-label={t('Close settings', '关闭设置')}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      <div className="mt-4 grid gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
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
              <option key={size} value={size} className="bg-[#17191d]">
                {size}
              </option>
            ))}
          </select>
        </label>

        <label className={fieldLabel}>
          <span>
            {t(
              `Smoothing · ${settings.smoothing.toFixed(2)}`,
              `平滑系数 · ${settings.smoothing.toFixed(2)}`,
            )}
          </span>
          <input
            type="range"
            min={0}
            max={0.95}
            step={0.05}
            value={settings.smoothing}
            onChange={(event) => onChange({ smoothing: Number(event.target.value) })}
            className="spectrum-range mt-2"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label={t('Max dB', 'dB 最大')}
            value={settings.dbMax}
            min={-80}
            max={0}
            step={5}
            suffix="dB"
            onChange={(dbMax) => onChange({ dbMax })}
          />
          <NumberField
            label={t('Min dB', 'dB 最小')}
            value={settings.dbMin}
            min={-160}
            max={-30}
            step={5}
            suffix="dB"
            onChange={(dbMin) => onChange({ dbMin })}
          />
        </div>

        <div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label={t('Min frequency', '频率最小')}
              value={settings.freqMin}
              min={10}
              max={20000}
              step={10}
              suffix="Hz"
              onChange={(freqMin) => onChange({ freqMin })}
            />
            <NumberField
              label={t('Max frequency', '频率最大')}
              value={settings.freqMax}
              min={100}
              max={maxFrequency}
              step={500}
              suffix="Hz"
              onChange={(freqMax) => onChange({ freqMax })}
            />
          </div>
          <p className="mt-1 font-mono text-[10px] text-white/65">
            {t(
              `Nyquist limit: ${maxFrequency.toLocaleString()} Hz`,
              `Nyquist 上限 ${maxFrequency.toLocaleString()} Hz`,
            )}
          </p>
        </div>

        <label className={fieldLabel}>
          <span>{t('Peak labels', '峰值标注数量')}</span>
          <select
            value={settings.peakCount}
            onChange={(event) => onChange({ peakCount: Number(event.target.value) as PeakCount })}
            className={inputClass}
          >
            {[3, 4, 5].map((count) => (
              <option key={count} value={count} className="bg-[#17191d]">
                {t(String(count), `${count} 个`)}
              </option>
            ))}
          </select>
        </label>

        <label className={fieldLabel}>
          <span>
            {t(
              `Time window · ${settings.historySeconds}s`,
              `声谱图时间窗口 · ${settings.historySeconds}s`,
            )}
          </span>
          <input
            type="range"
            min={5}
            max={60}
            step={5}
            value={settings.historySeconds}
            onChange={(event) => onChange({ historySeconds: Number(event.target.value) })}
            className="spectrum-range mt-2"
          />
        </label>

        <div className="flex items-end justify-between gap-3 sm:col-span-2 lg:col-span-1">
          <div>
            <span className="text-[10.5px] text-white/70">{t('Peak hold', '峰值保持')}</span>
            <div className="mt-1.5 flex items-center gap-2">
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
                    settings.maxHold
                      ? 'bg-[#b34a52]/70 ring-[#b34a52]/55'
                      : 'bg-white/12 ring-white/15',
                  )}
                >
                  <span
                    className="absolute left-[3px] top-1/2 size-3.5 -translate-y-1/2 rounded-full bg-white shadow-sm transition-transform"
                    style={{
                      transform: `translate(${settings.maxHold ? 16 : 0}px, -50%)`,
                    }}
                  />
                </span>
              </button>
              <span className="font-mono text-[10px] text-white/65">
                {settings.maxHold ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onResetMaxHold}
            className="flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-[10.5px] text-white/75 transition-colors hover:border-white/25 hover:text-white"
          >
            <RotateCcwIcon size={12} />
            {t('Reset peaks', '重置峰值')}
          </button>
        </div>
      </div>
    </div>
  );
}
