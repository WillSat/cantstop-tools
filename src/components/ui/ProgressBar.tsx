import { cn } from '../../lib/utils';

interface ProgressBarProps {
  value?: number;
  indeterminate?: boolean;
  className?: string;
  label?: string;
}

export function ProgressBar({ value = 0, indeterminate = false, className, label }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn(
        'relative h-[3px] w-full overflow-hidden rounded-full bg-line',
        indeterminate && 'progress-indeterminate',
        className,
      )}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
    >
      <span
        className={cn(
          'absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-500 ease-out',
          indeterminate ? 'w-1/3' : 'w-full',
        )}
        style={indeterminate ? undefined : { width: `${clamped}%` }}
      />
    </div>
  );
}

export function StepDots({ steps, active }: { steps: number; active: number }) {
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: steps }, (_, index) => (
        <span
          key={index}
          className={cn(
            'h-1 rounded-full transition-all duration-300',
            index < active ? 'w-4 bg-accent' : 'w-1.5 bg-line-strong',
          )}
        />
      ))}
    </div>
  );
}
