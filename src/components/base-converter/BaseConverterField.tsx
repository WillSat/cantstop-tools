import { cn } from '../../lib/utils';
import { IconButton } from '../ui/IconButton';
import { AlertIcon, CopyIcon } from '../icons';
import type { Base } from '../../lib/baseConverter';

export interface BaseConverterFieldProps {
  base: Base;
  badge: string;
  name: string;
  digits: string;
  value: string;
  error: string | null;
  placeholder: string;
  copyLabel: string;
  inputMode: 'numeric' | 'text';
  className?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  onCopy: () => void;
}

/**
 * One editable base row: a fixed label block, a monospace input and a copy
 * action. On narrow screens the label and the copy button share the first
 * line while the input wraps underneath.
 */
export function BaseConverterField({
  base,
  badge,
  name,
  digits,
  value,
  error,
  placeholder,
  copyLabel,
  inputMode,
  className,
  onChange,
  onBlur,
  onCopy,
}: BaseConverterFieldProps) {
  const inputId = `base-input-${base}`;
  const errorId = `${inputId}-error`;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 transition-colors focus-within:bg-accent-soft/70 focus-within:shadow-[inset_3px_0_var(--accent)] sm:flex-nowrap sm:px-5',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:block sm:w-[150px] sm:flex-none">
        <label htmlFor={inputId} className="block min-w-0 cursor-pointer">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              {badge}
            </span>
            <span className="text-[13px] font-medium text-ink">{name}</span>
          </span>
          <span className="mt-0.5 block text-[10px] leading-relaxed text-faint">{digits}</span>
        </label>
        <span className="-mr-1 shrink-0 sm:hidden">
          <IconButton label={copyLabel} onClick={onCopy} disabled={!value}>
            <CopyIcon size={14} />
          </IconButton>
        </span>
      </div>

      <div className="order-last flex w-full min-w-0 flex-col gap-1 sm:order-none sm:flex-1">
        <input
          id={inputId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-label={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          inputMode={inputMode}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          className={cn(
            'h-10.5 w-full min-w-0 rounded-xl border px-3 font-mono text-base tracking-[0.01em] text-ink outline-none transition-colors placeholder:font-sans placeholder:text-[11px] placeholder:text-faint focus:border-accent/60 focus:bg-surface',
            error
              ? 'border-danger/50 bg-danger/5 focus:border-danger/60'
              : 'border-line bg-surface',
          )}
        />
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-start gap-1.5 text-[11px] leading-relaxed text-danger"
          >
            <AlertIcon size={11} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>

      <span className="hidden shrink-0 sm:block">
        <IconButton label={copyLabel} onClick={onCopy} disabled={!value}>
          <CopyIcon size={14} />
        </IconButton>
      </span>
    </div>
  );
}
