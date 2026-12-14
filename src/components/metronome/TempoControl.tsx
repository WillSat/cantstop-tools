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

  const commit = () => {
    const next = Number(draft);
    setFocused(false);
    if (!Number.isFinite(next)) return;
    if (unit === 'bpm') onBpmChange(next);
    else onSecondsChange(next);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <span className="mono-label">{t('Tempo', '速度')}</span>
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
                'h-9 rounded-md px-3 text-[11.5px] transition-colors',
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

      <div className="relative mt-6 flex h-[220px] items-center justify-center sm:h-[252px]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-[196px] rounded-full border border-accent/15 sm:size-[232px]"
        />
        <span
          key={pulse}
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute size-[196px] rounded-full border border-accent/30 sm:size-[232px]',
            isRunning && 'animate-metronome-pulse',
          )}
        />
        <div className="relative flex flex-col items-center">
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
            className="w-[4.4ch] min-w-0 bg-transparent text-center text-[clamp(3.6rem,12vw,5.6rem)] font-medium tabular-nums leading-none tracking-[-0.065em] text-ink outline-none focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-accent/20"
          />
          <span className="mt-2 shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
            {unit === 'bpm' ? 'BPM' : t('seconds / beat', '秒 / 拍')}
          </span>
        </div>
      </div>

      <p className="text-center text-[11px] text-muted">
        {unit === 'bpm'
          ? t(`${seconds.toFixed(2)} s per beat`, `每拍 ${seconds.toFixed(2)} 秒`)
          : t(
              `≈ ${bpm} BPM · ${seconds.toFixed(2)} s per beat`,
              `≈ ${bpm} BPM · 每拍 ${seconds.toFixed(2)} 秒`,
            )}
      </p>

      <div className="mt-5">
        <input
          type="range"
          min={unit === 'bpm' ? bpmMin : secondsMin}
          max={unit === 'bpm' ? bpmMax : secondsMax}
          step={unit === 'bpm' ? 1 : 0.01}
          value={unit === 'bpm' ? bpm : seconds}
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
          className="tempo-range w-full"
        />
        <div className="mt-1 flex justify-between font-mono text-[9px] text-faint">
          <span>{unit === 'bpm' ? bpmMin : secondsMin.toFixed(2)}</span>
          <span>{unit === 'bpm' ? bpmMax : secondsMax.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
