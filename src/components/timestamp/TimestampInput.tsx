import { cn } from '../../lib/utils';
import type { TimeInputMode } from '../../lib/time/timestamp';
import { ClockIcon, AlertIcon } from '../icons';

interface TimestampInputProps {
  mode: TimeInputMode;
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

const MODES: Array<{ id: TimeInputMode; label: string }> = [
  { id: 'timestamp', label: '时间戳' },
  { id: 'date', label: '日期文本' },
];

const EXAMPLES: Record<TimeInputMode, string[]> = {
  timestamp: ['1700000000', '1700000000000'],
  date: ['2026-11-29 16:00:00', '2026-11-29T16:00:00+08:00'],
};

export function TimestampInput({
  mode,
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
        <h2 className="text-[13px] font-medium text-ink">输入</h2>
        <div className="flex gap-0.5 rounded-lg bg-sunken p-0.5" role="group" aria-label="输入类型">
          {MODES.map((item) => {
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onModeChange(item.id)}
                className={cn(
                  'h-7 rounded-md px-2.5 text-[11px] transition-colors',
                  active ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <input
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-label={isTimestamp ? 'Unix 时间戳' : '日期文本'}
        aria-invalid={Boolean(error)}
        inputMode={isTimestamp ? 'numeric' : 'text'}
        autoComplete="off"
        spellCheck={false}
        placeholder={isTimestamp ? '例如 1764400000' : '例如 2026-11-29 16:00:00'}
        className="mt-5 h-12 w-full rounded-xl border border-line bg-surface px-3.5 font-mono text-[14px] tracking-[-0.01em] text-ink outline-none transition-colors placeholder:font-sans placeholder:text-faint focus:border-accent/60"
      />

      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[10px] leading-relaxed text-faint">
          {isTimestamp ? 'Unix 秒或毫秒' : 'ISO 8601 / YYYY-MM-DD HH:mm:ss'}
        </span>
        <div className="flex shrink-0 items-center gap-3 text-[10.5px]">
          <button
            type="button"
            onClick={onNow}
            className="flex items-center gap-1 text-muted transition-colors hover:text-ink"
          >
            <ClockIcon size={12} />
            当前
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={!value}
            className="text-muted transition-colors hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          >
            清空
          </button>
        </div>
      </div>

      {error ? (
        <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-danger">
          <AlertIcon size={12} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}

      <div className="mt-6">
        <span className="mono-label">示例</span>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES[mode].map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => onValueChange(example)}
              className="rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[9.5px] tracking-[0.01em] text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-4 text-[10px] text-faint lg:mt-auto">
        <span>本地时区</span>
        <span className="font-mono">
          {zone} · {offset}
        </span>
      </div>
    </div>
  );
}
