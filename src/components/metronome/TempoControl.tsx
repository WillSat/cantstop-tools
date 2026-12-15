import { useState } from 'react';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import type { MetronomeUnit } from '../../lib/audio/metronome';

interface TempoControlProps {
  unit: MetronomeUnit;
  seconds: number;
  bpm: number;
  pulse: number;
  isRunning: boolean;
  bpmMin: number;
  bpmMax: number;
  secondsMin: number;
  secondsMax: number;
  onUnitChange: (unit: MetronomeUnit) => void;
  onBpmChange: (bpm: number) => void;
  onSecondsChange: (seconds: number) => void;
}

export function TempoControl({
  unit,
  seconds,
  bpm,
  pulse,
  isRunning,
  bpmMin,
  bpmMax,
  secondsMin,
  secondsMax,
  onUnitChange,
  onBpmChange,
  onSecondsChange,
}: TempoControlProps) {
  const display = unit === 'bpm' ? String(bpm) : seconds.toFixed(2);
  const [draft, setDraft] = useState(display);
  const [focused, setFocused] = useState(false);
  const value = focused ? draft : display;

  const isBpm = unit === 'bpm';
  const min = isBpm ? bpmMin : secondsMin;
  const max = isBpm ? bpmMax : secondsMax;
  const current = isBpm ? bpm : seconds;
  const step = isBpm ? 1 : 0.01;
  const change = isBpm ? onBpmChange : onSecondsChange;
  const stepButton = (increase: boolean) => (
    <button
      type="button"
      aria-label={increase ? t('Increase value', '增大数值') : t('Decrease value', '减小数值')}
      disabled={increase ? current >= max : current <= min}
      onClick={() => change(current + (increase ? step : -step))}
      className="size-11 shrink-0 rounded-full border border-line text-2xl text-ink transition-colors hover:bg-sunken disabled:opacity-40"
    >
      {increase ? '+' : '−'}
    </button>
  );

  const commit = () => {
    const next = Number(draft);
    setFocused(false);
    if (!draft.trim() || draft === display || !Number.isFinite(next)) return;
    if (unit === 'bpm') onBpmChange(next);
    else onSecondsChange(next);
  };

  return (
    <div>
      <div className="flex items-center justify-center">
        <div
          className="flex gap-0.5 rounded-lg bg-sunken p-0.5"
          role="group"
          aria-label={t('Tempo unit', '速度单位')}
        >
          {(
            [
              { id: 'bpm', label: 'BPM' },
              { id: 'seconds', label: t('Seconds', '秒') },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={unit === item.id}
              onClick={() => onUnitChange(item.id)}
              className={cn(
                'h-10 rounded-md px-5 text-[13px] transition-colors',
                unit === item.id
                  ? 'bg-surface font-medium text-ink shadow-sm'
                  : 'text-muted hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-4 flex h-[155px] items-center justify-between sm:h-[188px] [container-type:inline-size]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 size-[148px] rounded-full border border-line sm:size-[200px]"
        />
        <span
          key={pulse}
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute left-1/2 -translate-x-1/2 size-[148px] rounded-full border border-accent/40 sm:size-[200px]',
            isRunning && 'animate-metronome-pulse',
          )}
        />
        {stepButton(false)}
        <div className="relative flex min-w-0 flex-col items-center">
          <input
            value={value}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={(event) => {
              setDraft(display);
              setFocused(true);
              event.currentTarget.select();
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            inputMode="decimal"
            aria-label={
              unit === 'bpm'
                ? t('Beats per minute (BPM)', '每分钟拍数 BPM')
                : t('Seconds per beat', '每拍秒数')
            }
            className="w-full min-w-0 bg-transparent text-center text-[clamp(2.75rem,16cqw,5.3rem)] font-medium tabular-nums leading-none tracking-[-0.065em] text-ink outline-none focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-accent/20"
          />
          <span className="mt-2 shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
            {unit === 'bpm' ? 'BPM' : t('seconds / beat', '秒 / 拍')}
          </span>
        </div>
        {stepButton(true)}
      </div>

      <p className="mt-2 text-center text-xs text-muted">
        {unit === 'bpm'
          ? t(`${seconds.toFixed(2)} s per beat`, `每拍 ${seconds.toFixed(2)} 秒`)
          : t(
              `≈ ${bpm} BPM · ${seconds.toFixed(2)} s per beat`,
              `≈ ${bpm} BPM · 每拍 ${seconds.toFixed(2)} 秒`,
            )}
      </p>

      <div className="relative mt-3">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-1.5 flex h-6 items-center justify-between"
        >
          {Array.from({ length: 57 }, (_, i) => (
            <span key={i} className={cn('w-px bg-line-strong', i % 7 === 0 ? 'h-5' : 'h-2')} />
          ))}
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={current}
          aria-label={
            unit === 'bpm'
              ? t('BPM slider', 'BPM 滑杆')
              : t('Seconds per beat slider', '每拍秒数滑杆')
          }
          onChange={(event) => {
            const value = Number(event.target.value);
            if (unit === 'bpm') onBpmChange(value);
            else onSecondsChange(value);
          }}
          className="tempo-range relative block w-full"
        />
        <div className="mt-1 flex justify-between font-mono text-[11px] text-faint">
          <span>{isBpm ? min : min.toFixed(2)}</span>
          <span>{isBpm ? (min + max) / 2 : ((min + max) / 2).toFixed(2)}</span>
          <span>{unit === 'bpm' ? bpmMax : secondsMax.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
