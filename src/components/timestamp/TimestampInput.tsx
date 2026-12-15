import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import {
  detectTimestampUnit,
  type TimestampUnit,
  type TimeInputMode,
} from '../../lib/time/timestamp';
import { ClockIcon, AlertIcon } from '../icons';

interface TimestampInputProps {
  mode: TimeInputMode;
  unit: TimestampUnit;
  onUnitChange: (unit: TimestampUnit) => void;
  value: string;
  error: string | null;
  zone: string;
  offset: string;
  className?: string;
  onModeChange: (mode: TimeInputMode) => void;
  onValueChange: (value: string) => void;
  onNow: () => void;
  onClear: () => void;
}

type Copy = readonly [english: string, chinese: string];

const MODES: Array<{ id: TimeInputMode; label: Copy }> = [
  { id: 'timestamp', label: ['Timestamp', '时间戳'] },
  { id: 'date', label: ['Date string', '日期文本'] },
];

const EXAMPLES: Record<TimeInputMode, string[]> = {
  timestamp: ['1700000000', '1700000000000'],
  date: ['2026-11-29 16:00:00', '2026-11-29T16:00:00+08:00'],
};

export function TimestampInput({
  mode,
  unit,
  onUnitChange,
  value,
  error,
  zone,
  offset,
  className,
  onModeChange,
  onValueChange,
  onNow,
  onClear,
}: TimestampInputProps) {
  const isTimestamp = mode === 'timestamp';

  return (
    <div className={cn('flex h-full flex-col p-5 sm:p-6', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-medium text-ink">{t('Input', '输入')}</h2>
        <div
          className="flex gap-0.5 rounded-lg bg-sunken p-0.5"
          role="group"
          aria-label={t('Input type', '输入类型')}
        >
          {MODES.map((item) => {
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onModeChange(item.id)}
                className={cn(
                  'h-9 rounded-md px-3 text-[12px] transition-colors',
                  active
                    ? 'bg-surface font-medium text-ink shadow-sm'
                    : 'text-muted hover:text-ink',
                )}
              >
                {t(item.label[0], item.label[1])}
              </button>
            );
          })}
        </div>
      </div>

      <input
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-label={isTimestamp ? t('Unix timestamp', 'Unix 时间戳') : t('Date string', '日期文本')}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'timestamp-error' : undefined}
        inputMode={isTimestamp ? 'decimal' : 'text'}
        autoComplete="off"
        spellCheck={false}
        placeholder={
          isTimestamp
            ? t('e.g. 1764400000', '例如 1764400000')
            : t('e.g. 2026-11-29 16:00:00', '例如 2026-11-29 16:00:00')
        }
        className="mt-5 h-12 w-full rounded-xl border border-line bg-surface px-3.5 font-mono text-base tracking-[-0.01em] text-ink outline-none transition-colors placeholder:font-sans placeholder:text-faint focus:border-accent/60"
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {isTimestamp ? (
          <select
            aria-label={t('Timestamp unit', '时间戳单位')}
            value={unit}
            onChange={(e) => onUnitChange(e.target.value as TimestampUnit)}
            className="h-10 rounded-lg border border-line bg-surface px-2 text-[13px]"
          >
            <option value="auto">
              {!value.trim() || error
                ? t('Auto', '自动识别')
                : detectTimestampUnit(value) === 'seconds'
                  ? t('Auto · seconds', '自动 · 秒')
                  : t('Auto · milliseconds', '自动 · 毫秒')}
            </option>
            <option value="seconds">{t('Seconds', '秒')}</option>
            <option value="milliseconds">{t('Milliseconds', '毫秒')}</option>
          </select>
        ) : (
          <span className="text-xs text-faint">ISO 8601 / YYYY-MM-DD HH:mm:ss</span>
        )}
        <div className="flex shrink-0 items-center gap-1 text-[11.5px]">
          <button
            type="button"
            onClick={onNow}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            <ClockIcon size={13} />
            {t('Now', '当前')}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={!value}
            className="inline-flex h-9 items-center rounded-full px-2.5 text-muted transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          >
            {t('Clear', '清空')}
          </button>
        </div>
      </div>

      {error ? (
        <p
          id="timestamp-error"
          role="alert"
          className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-danger"
        >
          <AlertIcon size={12} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}

      <div className="mt-6">
        <span className="mono-label">{t('Examples', '示例')}</span>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES[mode].map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                onUnitChange('auto');
                onValueChange(example);
              }}
              className="inline-flex h-9 items-center rounded-full border border-line bg-surface px-3 font-mono text-[11px] tracking-[0.01em] text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-4 text-[10.5px] text-faint lg:mt-auto">
        <span className="whitespace-nowrap">{t('Local time zone', '本地时区')}</span>
        <span className="min-w-0 break-words text-right font-mono">
          {zone} · {offset}
        </span>
      </div>
    </div>
  );
}
